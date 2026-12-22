from collections import defaultdict
from datetime import datetime, timezone
from flask import Blueprint, g, jsonify, request
from werkzeug.security import generate_password_hash
from config import Config
from services.aws_service import aws_service
from utils.activity_logger import log_user_activity
from utils.auth_middleware import admin_required

admin_bp = Blueprint("admin", __name__, url_prefix="/api/admin")


def ensure_admin_account():
    """Ensure the platform Admin account exists with configured credentials."""
    users = aws_service.db_scan_all(Config.AWS_DYNAMODB_USERS_TABLE)
    admin_email = "admin123"
    existing = next(
        (u for u in users if u.get("user_id") == "admin-eventflow-001" or u.get("email", "").lower() in ("admin123", "admin@eventflow.io")),
        None,
    )
    if existing:
        existing["email"] = admin_email
        existing["password_hash"] = generate_password_hash("admin123")
        existing["role"] = "Admin"
        existing["is_admin"] = True
        existing["updated_at"] = datetime.now(timezone.utc).isoformat()
        aws_service.db_put_item(Config.AWS_DYNAMODB_USERS_TABLE, "user_id", existing)
        return

    now = datetime.now(timezone.utc).isoformat()
    admin_user = {
        "user_id": "admin-eventflow-001",
        "full_name": "System Administrator",
        "email": admin_email,
        "password_hash": generate_password_hash("admin123"),
        "auth_provider": "email",
        "role": "Admin",
        "is_admin": True,
        "is_disabled": False,
        "organization": "EventFlow Commerce HQ",
        "preferences": {
            "theme": "light",
            "date_format": "YYYY-MM-DD",
            "time_format": "24h",
            "default_grouping": "category",
        },
        "created_at": now,
        "updated_at": now,
    }
    aws_service.db_put_item(Config.AWS_DYNAMODB_USERS_TABLE, "user_id", admin_user)


@admin_bp.route("/overview", methods=["GET"])
@admin_required
def get_admin_overview():
    users = aws_service.db_scan_all(Config.AWS_DYNAMODB_USERS_TABLE)
    datasets = aws_service.db_scan_all(Config.AWS_DYNAMODB_DATASETS_TABLE)
    analyses = aws_service.db_scan_all(Config.AWS_DYNAMODB_ANALYSES_TABLE)
    logs = aws_service.db_scan_all(Config.AWS_DYNAMODB_ACTIVITY_TABLE)

    analyses_sorted = sorted(analyses, key=lambda x: x.get("created_at", ""), reverse=True)
    latest_by_ds = {}
    for a in analyses_sorted:
        ds_id = a.get("dataset_id")
        if ds_id and ds_id not in latest_by_ds:
            latest_by_ds[ds_id] = a

    total_events = 0
    total_orders = 0
    total_revenue = 0.0
    for a in latest_by_ds.values():
        s = a.get("results", {}).get("summary", {})
        total_events += int(s.get("total_count", 0))
        total_orders += int(s.get("total_orders", 0))
        total_revenue += float(s.get("total_sales_revenue", 0.0))

    total_storage_bytes = sum(int(d.get("file_size", 0)) for d in datasets)
    suspended_users = sum(1 for u in users if u.get("is_disabled"))

    return jsonify({
        "total_users": len(users),
        "active_users": len(users) - suspended_users,
        "suspended_users": suspended_users,
        "total_datasets": len(datasets),
        "total_analyses": len(analyses),
        "total_events_processed": total_events,
        "total_orders": total_orders,
        "total_sales_revenue": round(total_revenue, 2),
        "total_storage_bytes": total_storage_bytes,
        "total_activity_logs": len(logs),
    }), 200


@admin_bp.route("/users", methods=["GET"])
@admin_required
def list_all_users():
    users = aws_service.db_scan_all(Config.AWS_DYNAMODB_USERS_TABLE)
    datasets = aws_service.db_scan_all(Config.AWS_DYNAMODB_DATASETS_TABLE)
    analyses = aws_service.db_scan_all(Config.AWS_DYNAMODB_ANALYSES_TABLE)
    logs = aws_service.db_scan_all(Config.AWS_DYNAMODB_ACTIVITY_TABLE)

    ds_count = defaultdict(int)
    for d in datasets:
        ds_count[d.get("user_id")] += 1

    latest_by_ds = {}
    for a in sorted(analyses, key=lambda x: x.get("created_at", ""), reverse=True):
        ds_id = a.get("dataset_id")
        if ds_id and ds_id not in latest_by_ds:
            latest_by_ds[ds_id] = a

    rev_by_user = defaultdict(float)
    orders_by_user = defaultdict(int)
    for a in latest_by_ds.values():
        uid = a.get("user_id")
        s = a.get("results", {}).get("summary", {})
        rev_by_user[uid] += float(s.get("total_sales_revenue", 0.0))
        orders_by_user[uid] += int(s.get("total_orders", 0))

    last_active = {}
    for l in sorted(logs, key=lambda x: x.get("timestamp", ""), reverse=True):
        uid = l.get("user_id")
        if uid and uid not in last_active:
            last_active[uid] = l.get("timestamp")

    result = []
    for u in users:
        uid = u["user_id"]
        result.append({
            "user_id": uid,
            "full_name": u.get("full_name", ""),
            "email": u.get("email", ""),
            "role": u.get("role", "Analyst"),
            "is_admin": u.get("role", "").lower() == "admin" or bool(u.get("is_admin")),
            "is_disabled": bool(u.get("is_disabled", False)),
            "auth_provider": u.get("auth_provider", "email"),
            "organization": u.get("organization", "EventFlow Cloud"),
            "datasets_count": ds_count[uid],
            "orders_count": orders_by_user[uid],
            "revenue": round(rev_by_user[uid], 2),
            "last_active": last_active.get(uid) or u.get("updated_at") or u.get("created_at"),
            "created_at": u.get("created_at"),
        })

    result.sort(key=lambda x: x.get("created_at") or "", reverse=True)
    return jsonify({"users": result}), 200


@admin_bp.route("/users/<target_user_id>/details", methods=["GET"])
@admin_required
def get_user_full_details(target_user_id: str):
    user = aws_service.db_get_item(Config.AWS_DYNAMODB_USERS_TABLE, "user_id", target_user_id)
    if not user:
        return jsonify({"error": "User not found."}), 404

    all_logs = aws_service.db_scan_all(Config.AWS_DYNAMODB_ACTIVITY_TABLE)
    user_logs = [l for l in all_logs if l.get("user_id") == target_user_id]
    user_logs.sort(key=lambda x: x.get("timestamp", ""), reverse=True)

    login_actions = {"user_login", "google_login"}
    login_logs = [l for l in user_logs if l.get("action") in login_actions]
    logout_logs = [l for l in user_logs if l.get("action") == "user_logout"]

    analyses = aws_service.db_query_by_user(Config.AWS_DYNAMODB_ANALYSES_TABLE, target_user_id)
    latest_by_ds = {}
    for a in sorted(analyses, key=lambda x: x.get("created_at", ""), reverse=True):
        ds_id = a.get("dataset_id")
        if ds_id and ds_id not in latest_by_ds:
            latest_by_ds[ds_id] = a

    total_orders = sum(int(a.get("results", {}).get("summary", {}).get("total_orders", 0)) for a in latest_by_ds.values())
    total_revenue = round(sum(float(a.get("results", {}).get("summary", {}).get("total_sales_revenue", 0.0)) for a in latest_by_ds.values()), 2)

    return jsonify({
        "user": {
            "user_id": user["user_id"],
            "full_name": user.get("full_name", ""),
            "email": user.get("email", ""),
            "role": user.get("role", "Analyst"),
            "is_admin": user.get("role", "").lower() == "admin" or bool(user.get("is_admin")),
            "is_disabled": bool(user.get("is_disabled", False)),
            "auth_provider": user.get("auth_provider", "email"),
            "organization": user.get("organization", "EventFlow Cloud"),
            "has_password": bool(user.get("password_hash")),
            "created_at": user.get("created_at"),
            "updated_at": user.get("updated_at"),
        },
        "session_summary": {
            "total_logins": len(login_logs),
            "total_logouts": len(logout_logs),
            "last_login_at": login_logs[0].get("timestamp") if login_logs else None,
            "last_logout_at": logout_logs[0].get("timestamp") if logout_logs else None,
            "last_active_at": user_logs[0].get("timestamp") if user_logs else user.get("updated_at"),
            "total_actions": len(user_logs),
            "orders_count": total_orders,
            "revenue": total_revenue,
            "analyses_count": len(analyses),
        },
        "logs": user_logs[:100],
    }), 200


@admin_bp.route("/users/<target_user_id>", methods=["PUT"])
@admin_required
def update_user_admin(target_user_id: str):
    user = aws_service.db_get_item(Config.AWS_DYNAMODB_USERS_TABLE, "user_id", target_user_id)
    if not user:
        return jsonify({"error": "User not found."}), 404

    data = request.get_json(silent=True) or {}
    if target_user_id == g.current_user["user_id"]:
        if data.get("is_disabled") is True:
            return jsonify({"error": "You cannot suspend your own admin account."}), 400
        if "role" in data and data["role"] != "Admin":
            return jsonify({"error": "You cannot demote your own admin role."}), 400

    if "role" in data and data["role"] in ("Admin", "Analyst", "Viewer"):
        user["role"] = data["role"]
        user["is_admin"] = data["role"] == "Admin"
    if "is_disabled" in data:
        user["is_disabled"] = bool(data["is_disabled"])
    if "organization" in data:
        user["organization"] = (data["organization"] or "").strip()

    user["updated_at"] = datetime.now(timezone.utc).isoformat()
    aws_service.db_put_item(Config.AWS_DYNAMODB_USERS_TABLE, "user_id", user)

    log_user_activity(
        g.current_user["user_id"],
        g.current_user["email"],
        g.current_user["full_name"],
        "admin_user_update",
        f"Updated {user['email']} (role={user.get('role')}, suspended={user.get('is_disabled', False)})",
    )

    return jsonify({"message": f"Updated user {user['email']}."}), 200


@admin_bp.route("/users/<target_user_id>", methods=["DELETE"])
@admin_required
def delete_user_admin(target_user_id: str):
    if target_user_id == g.current_user["user_id"]:
        return jsonify({"error": "You cannot delete your own admin account."}), 400

    user = aws_service.db_get_item(Config.AWS_DYNAMODB_USERS_TABLE, "user_id", target_user_id)
    if not user:
        return jsonify({"error": "User not found."}), 404

    # Delete user's datasets, S3 files, and analyses
    datasets = aws_service.db_query_by_user(Config.AWS_DYNAMODB_DATASETS_TABLE, target_user_id)
    for d in datasets:
        aws_service.s3_delete_file(d["s3_key"])
        aws_service.db_delete_item(Config.AWS_DYNAMODB_DATASETS_TABLE, "dataset_id", d["dataset_id"])

    analyses = aws_service.db_query_by_user(Config.AWS_DYNAMODB_ANALYSES_TABLE, target_user_id)
    for a in analyses:
        aws_service.db_delete_item(Config.AWS_DYNAMODB_ANALYSES_TABLE, "analysis_id", a["analysis_id"])

    aws_service.db_delete_item(Config.AWS_DYNAMODB_USERS_TABLE, "user_id", target_user_id)

    log_user_activity(
        g.current_user["user_id"],
        g.current_user["email"],
        g.current_user["full_name"],
        "admin_user_delete",
        f"Deleted user {user['email']} and {len(datasets)} dataset(s)",
    )

    return jsonify({"message": f"Deleted user {user['email']} and all associated data."}), 200


@admin_bp.route("/activity", methods=["GET"])
@admin_required
def get_all_activity():
    logs = aws_service.db_scan_all(Config.AWS_DYNAMODB_ACTIVITY_TABLE)
    logs.sort(key=lambda x: x.get("timestamp", ""), reverse=True)
    return jsonify({"logs": logs[:150]}), 200


@admin_bp.route("/datasets", methods=["GET"])
@admin_required
def get_all_datasets():
    users = {u["user_id"]: u for u in aws_service.db_scan_all(Config.AWS_DYNAMODB_USERS_TABLE)}
    datasets = aws_service.db_scan_all(Config.AWS_DYNAMODB_DATASETS_TABLE)
    datasets.sort(key=lambda x: x.get("uploaded_at", ""), reverse=True)

    enriched = []
    for d in datasets:
        owner = users.get(d.get("user_id"), {})
        enriched.append({
            **d,
            "owner_name": owner.get("full_name", "Unknown"),
            "owner_email": owner.get("email", "Unknown"),
        })

    return jsonify({"datasets": enriched}), 200


@admin_bp.route("/datasets/<dataset_id>", methods=["DELETE"])
@admin_required
def delete_any_dataset(dataset_id: str):
    item = aws_service.db_get_item(Config.AWS_DYNAMODB_DATASETS_TABLE, "dataset_id", dataset_id)
    if not item:
        return jsonify({"error": "Dataset not found."}), 404

    aws_service.s3_delete_file(item["s3_key"])
    aws_service.db_delete_item(Config.AWS_DYNAMODB_DATASETS_TABLE, "dataset_id", dataset_id)

    analyses = aws_service.db_scan_all(Config.AWS_DYNAMODB_ANALYSES_TABLE)
    for a in analyses:
        if a.get("dataset_id") == dataset_id:
            aws_service.db_delete_item(Config.AWS_DYNAMODB_ANALYSES_TABLE, "analysis_id", a["analysis_id"])

    log_user_activity(
        g.current_user["user_id"],
        g.current_user["email"],
        g.current_user["full_name"],
        "admin_dataset_delete",
        f"Deleted dataset '{item.get('dataset_name')}'",
    )

    return jsonify({"message": "Dataset deleted by administrator."}), 200
