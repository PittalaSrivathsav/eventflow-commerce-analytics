import uuid
from datetime import datetime, timedelta, timezone
import requests as http_requests
from flask import Blueprint, g, jsonify, request
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token
from werkzeug.security import check_password_hash, generate_password_hash
from config import Config
from services.aws_service import aws_service
from utils.activity_logger import log_user_activity
from utils.auth_middleware import generate_token, token_required

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")


def _find_user_by_email(email: str):
    email_lower = email.strip().lower()
    users = aws_service.db_scan_all(Config.AWS_DYNAMODB_USERS_TABLE)
    for u in users:
        if u.get("email", "").lower() == email_lower:
            return u
    return None


@auth_bp.route("/register", methods=["POST"])
def register():
    data = request.get_json(silent=True) or {}
    full_name = (data.get("full_name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    if not full_name or len(full_name) < 2:
        return jsonify({"error": "Full name must be at least 2 characters."}), 400
    if not email or "@" not in email:
        return jsonify({"error": "Please provide a valid email address."}), 400
    if len(password) < 6:
        return jsonify({"error": "Password must be at least 6 characters."}), 400

    existing = _find_user_by_email(email)
    if existing:
        if existing.get("password_hash"):
            return jsonify({"error": "An account with this email already exists."}), 409
        # Account was created via Google OAuth without a password; link password to it
        existing["password_hash"] = generate_password_hash(password)
        existing["full_name"] = existing.get("full_name") or full_name
        existing["updated_at"] = datetime.now(timezone.utc).isoformat()
        aws_service.db_put_item(Config.AWS_DYNAMODB_USERS_TABLE, "user_id", existing)
        token = generate_token(existing["user_id"], existing["email"], existing["full_name"])
        return jsonify({
            "message": "Password linked to your account successfully.",
            "token": token,
            "user": {
                "user_id": existing["user_id"],
                "full_name": existing["full_name"],
                "email": existing["email"],
                "role": existing.get("role", "Analyst"),
                "organization": existing.get("organization", "EventFlow Cloud"),
                "has_password": True,
                "preferences": existing.get("preferences", {}),
                "created_at": existing.get("created_at"),
            },
        }), 200

    user_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    user_item = {
        "user_id": user_id,
        "full_name": full_name,
        "email": email,
        "password_hash": generate_password_hash(password),
        "role": "Analyst",
        "organization": "EventFlow Cloud",
        "preferences": {
            "theme": "dark",
            "date_format": "YYYY-MM-DD",
            "time_format": "24h",
            "default_grouping": "category",
        },
        "created_at": now,
        "updated_at": now,
    }
    aws_service.db_put_item(Config.AWS_DYNAMODB_USERS_TABLE, "user_id", user_item)
    token = generate_token(user_id, email, full_name)

    return jsonify({
        "message": "Account created successfully.",
        "token": token,
        "user": {
            "user_id": user_id,
            "full_name": full_name,
            "email": email,
            "role": user_item["role"],
            "organization": user_item["organization"],
            "preferences": user_item["preferences"],
            "created_at": now,
        },
    }), 201


@auth_bp.route("/login", methods=["POST"])
def login():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    if not email or not password:
        return jsonify({"error": "Email and password are required."}), 400

    user = _find_user_by_email(email)
    if not user:
        return jsonify({"error": "Invalid email or password."}), 401
    if user.get("is_disabled"):
        return jsonify({"error": "This account has been suspended by an administrator."}), 403
    if not user.get("password_hash"):
        return jsonify({
            "error": "This account uses Google Sign-In and has no password set yet. Sign in with Google, or use 'Forgot password' to set a password."
        }), 401
    if not check_password_hash(user["password_hash"], password):
        return jsonify({"error": "Invalid email or password."}), 401

    role = user.get("role", "Analyst")
    is_admin = role.lower() == "admin" or bool(user.get("is_admin"))
    token = generate_token(user["user_id"], user["email"], user["full_name"], role)
    log_user_activity(user["user_id"], user["email"], user["full_name"], "user_login", "Signed in via Email & Password")
    return jsonify({
        "message": "Logged in successfully.",
        "token": token,
        "user": {
            "user_id": user["user_id"],
            "full_name": user["full_name"],
            "email": user["email"],
            "role": role,
            "is_admin": is_admin,
            "organization": user.get("organization", "EventFlow Cloud"),
            "has_password": True,
            "preferences": user.get("preferences", {}),
            "created_at": user.get("created_at"),
        },
    }), 200


@auth_bp.route("/google", methods=["POST"])
def google_login():
    data = request.get_json(silent=True) or {}
    credential = (data.get("credential") or "").strip()
    access_token = (data.get("access_token") or "").strip()

    if not credential and not access_token:
        return jsonify({"error": "Google credential or access_token is required."}), 400

    email = None
    full_name = None
    google_sub = None
    avatar_url = None

    try:
        if credential:
            client_id = Config.GOOGLE_CLIENT_ID or None
            idinfo = google_id_token.verify_oauth2_token(
                credential,
                google_requests.Request(),
                audience=client_id,
            )
            email = (idinfo.get("email") or "").lower()
            full_name = idinfo.get("name") or email.split("@")[0]
            google_sub = idinfo.get("sub")
            avatar_url = idinfo.get("picture")
        else:
            resp = http_requests.get(
                "https://www.googleapis.com/oauth2/v3/userinfo",
                headers={"Authorization": f"Bearer {access_token}"},
                timeout=5,
            )
            if resp.status_code != 200:
                return jsonify({"error": "Failed to verify Google access token."}), 401
            info = resp.json()
            email = (info.get("email") or "").lower()
            full_name = info.get("name") or email.split("@")[0]
            google_sub = info.get("sub")
            avatar_url = info.get("picture")
    except Exception as exc:
        return jsonify({"error": f"Invalid Google token: {str(exc)}"}), 401

    if not email:
        return jsonify({"error": "Google account did not return an email address."}), 400

    user = _find_user_by_email(email)
    now = datetime.now(timezone.utc).isoformat()
    if not user:
        user_id = str(uuid.uuid4())
        user = {
            "user_id": user_id,
            "full_name": full_name,
            "email": email,
            "password_hash": "",
            "auth_provider": "google",
            "google_sub": google_sub,
            "avatar_url": avatar_url,
            "role": "Analyst",
            "organization": "EventFlow Cloud",
            "preferences": {
                "theme": "light",
                "date_format": "YYYY-MM-DD",
                "time_format": "24h",
                "default_grouping": "category",
            },
            "created_at": now,
            "updated_at": now,
        }
        aws_service.db_put_item(Config.AWS_DYNAMODB_USERS_TABLE, "user_id", user)
    else:
        if user.get("is_disabled"):
            return jsonify({"error": "This account has been suspended by an administrator."}), 403
        user["google_sub"] = google_sub or user.get("google_sub")
        user["avatar_url"] = avatar_url or user.get("avatar_url")
        user["updated_at"] = now
        aws_service.db_put_item(Config.AWS_DYNAMODB_USERS_TABLE, "user_id", user)

    role = user.get("role", "Analyst")
    is_admin = role.lower() == "admin" or bool(user.get("is_admin"))
    token = generate_token(user["user_id"], user["email"], user["full_name"], role)
    log_user_activity(user["user_id"], user["email"], user["full_name"], "google_login", "Signed in via Google OAuth")
    return jsonify({
        "message": "Signed in with Google.",
        "token": token,
        "user": {
            "user_id": user["user_id"],
            "full_name": user["full_name"],
            "email": user["email"],
            "role": role,
            "is_admin": is_admin,
            "organization": user.get("organization", "EventFlow Cloud"),
            "avatar_url": user.get("avatar_url"),
            "has_password": bool(user.get("password_hash")),
            "preferences": user.get("preferences", {}),
            "created_at": user.get("created_at"),
        },
    }), 200


@auth_bp.route("/forgot-password", methods=["POST"])
def forgot_password():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    if not email or "@" not in email:
        return jsonify({"error": "Please provide a valid email address."}), 400

    user = _find_user_by_email(email)
    reset_token = None
    if user:
        reset_token = str(uuid.uuid4())
        user["reset_token"] = reset_token
        user["reset_expires_at"] = (datetime.now(timezone.utc) + timedelta(hours=1)).isoformat()
        aws_service.db_put_item(Config.AWS_DYNAMODB_USERS_TABLE, "user_id", user)

    response = {
        "message": "If an account exists for that email, password reset instructions have been generated.",
    }
    # In local dev mode, return reset_token so the user can test the full reset flow end-to-end
    if reset_token and not aws_service.is_aws_mode():
        response["dev_reset_token"] = reset_token
    return jsonify(response), 200


@auth_bp.route("/reset-password", methods=["POST"])
def reset_password():
    data = request.get_json(silent=True) or {}
    token = (data.get("token") or "").strip()
    new_password = data.get("new_password") or ""

    if not token:
        return jsonify({"error": "Reset token is required."}), 400
    if len(new_password) < 6:
        return jsonify({"error": "Password must be at least 6 characters."}), 400

    users = aws_service.db_scan_all(Config.AWS_DYNAMODB_USERS_TABLE)
    target_user = next((u for u in users if u.get("reset_token") == token), None)
    if not target_user:
        return jsonify({"error": "Invalid or expired reset token."}), 400

    expires_at = target_user.get("reset_expires_at")
    if expires_at and datetime.fromisoformat(expires_at) < datetime.now(timezone.utc):
        return jsonify({"error": "Reset token has expired. Please request a new one."}), 400

    target_user["password_hash"] = generate_password_hash(new_password)
    target_user.pop("reset_token", None)
    target_user.pop("reset_expires_at", None)
    target_user["updated_at"] = datetime.now(timezone.utc).isoformat()
    aws_service.db_put_item(Config.AWS_DYNAMODB_USERS_TABLE, "user_id", target_user)

    return jsonify({"message": "Password has been reset successfully. You can now log in."}), 200


@auth_bp.route("/me", methods=["GET"])
@token_required
def me():
    user = aws_service.db_get_item(Config.AWS_DYNAMODB_USERS_TABLE, "user_id", g.current_user["user_id"])
    if not user:
        return jsonify({"error": "User not found."}), 404
    return jsonify({
        "user": {
            "user_id": user["user_id"],
            "full_name": user["full_name"],
            "email": user["email"],
            "role": user.get("role", "Analyst"),
            "is_admin": user.get("role", "").lower() == "admin" or bool(user.get("is_admin")),
            "organization": user.get("organization", "EventFlow Cloud"),
            "has_password": bool(user.get("password_hash")),
            "preferences": user.get("preferences", {}),
            "created_at": user.get("created_at"),
        }
    }), 200


@auth_bp.route("/logout", methods=["POST"])
@token_required
def logout_endpoint():
    log_user_activity(
        g.current_user["user_id"],
        g.current_user["email"],
        g.current_user["full_name"],
        "user_logout",
        "Signed out of EventFlow",
    )
    return jsonify({"message": "Logged out successfully."}), 200
