from datetime import datetime, timezone
from flask import Blueprint, g, jsonify, request
from werkzeug.security import check_password_hash, generate_password_hash
from config import Config
from services.aws_service import aws_service
from utils.auth_middleware import token_required

settings_bp = Blueprint("settings", __name__, url_prefix="/api/settings")


@settings_bp.route("/profile", methods=["GET"])
@token_required
def get_profile():
    user = aws_service.db_get_item(Config.AWS_DYNAMODB_USERS_TABLE, "user_id", g.current_user["user_id"])
    if not user:
        return jsonify({"error": "User not found."}), 404
    return jsonify({
        "profile": {
            "user_id": user["user_id"],
            "full_name": user["full_name"],
            "email": user["email"],
            "role": user.get("role", "Analyst"),
            "organization": user.get("organization", "EventFlow Cloud"),
            "preferences": user.get("preferences", {
                "theme": "dark",
                "date_format": "YYYY-MM-DD",
                "time_format": "24h",
                "default_grouping": "category",
            }),
            "created_at": user.get("created_at"),
        },
        "aws_config": {
            "aws_region": Config.AWS_REGION,
            "s3_bucket": Config.AWS_S3_BUCKET,
            "dynamodb_table": Config.AWS_DYNAMODB_ANALYSES_TABLE,
            "storage_mode": "aws" if aws_service.is_aws_mode() else "local",
        },
    }), 200


@settings_bp.route("/profile", methods=["PUT"])
@token_required
def update_profile():
    user = aws_service.db_get_item(Config.AWS_DYNAMODB_USERS_TABLE, "user_id", g.current_user["user_id"])
    if not user:
        return jsonify({"error": "User not found."}), 404

    data = request.get_json(silent=True) or {}
    full_name = (data.get("full_name") or "").strip()
    if full_name and len(full_name) >= 2:
        user["full_name"] = full_name
    if "role" in data:
        user["role"] = (data.get("role") or "Analyst").strip()
    if "organization" in data:
        user["organization"] = (data.get("organization") or "").strip()

    user["updated_at"] = datetime.now(timezone.utc).isoformat()
    aws_service.db_put_item(Config.AWS_DYNAMODB_USERS_TABLE, "user_id", user)

    return jsonify({
        "message": "Profile updated successfully.",
        "user": {
            "user_id": user["user_id"],
            "full_name": user["full_name"],
            "email": user["email"],
            "role": user.get("role"),
            "organization": user.get("organization"),
            "preferences": user.get("preferences", {}),
        },
    }), 200


@settings_bp.route("/preferences", methods=["PUT"])
@token_required
def update_preferences():
    user = aws_service.db_get_item(Config.AWS_DYNAMODB_USERS_TABLE, "user_id", g.current_user["user_id"])
    if not user:
        return jsonify({"error": "User not found."}), 404

    data = request.get_json(silent=True) or {}
    prefs = user.get("preferences", {})
    for key in ("theme", "date_format", "time_format", "default_grouping"):
        if key in data:
            prefs[key] = data[key]

    user["preferences"] = prefs
    user["updated_at"] = datetime.now(timezone.utc).isoformat()
    aws_service.db_put_item(Config.AWS_DYNAMODB_USERS_TABLE, "user_id", user)

    return jsonify({
        "message": "Application preferences saved.",
        "preferences": prefs,
    }), 200


@settings_bp.route("/password", methods=["PUT"])
@token_required
def change_password():
    user = aws_service.db_get_item(Config.AWS_DYNAMODB_USERS_TABLE, "user_id", g.current_user["user_id"])
    if not user:
        return jsonify({"error": "User not found."}), 404

    data = request.get_json(silent=True) or {}
    current_password = data.get("current_password") or ""
    new_password = data.get("new_password") or ""

    if user.get("password_hash"):
        if not check_password_hash(user["password_hash"], current_password):
            return jsonify({"error": "Current password is incorrect."}), 400
    if len(new_password) < 6:
        return jsonify({"error": "New password must be at least 6 characters."}), 400

    user["password_hash"] = generate_password_hash(new_password)
    user["updated_at"] = datetime.now(timezone.utc).isoformat()
    aws_service.db_put_item(Config.AWS_DYNAMODB_USERS_TABLE, "user_id", user)

    return jsonify({"message": "Password updated successfully. You can now also log in with email and password."}), 200
