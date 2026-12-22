from datetime import datetime, timedelta, timezone
from functools import wraps
import jwt
from flask import request, jsonify, g
from config import Config
from services.aws_service import aws_service


def generate_token(user_id: str, email: str, full_name: str, role: str = "Analyst") -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": user_id,
        "email": email,
        "full_name": full_name,
        "role": role,
        "iat": now,
        "exp": now + timedelta(hours=Config.JWT_EXPIRATION_HOURS),
    }
    return jwt.encode(payload, Config.JWT_SECRET_KEY, algorithm="HS256")


def decode_token(token: str) -> dict:
    return jwt.decode(token, Config.JWT_SECRET_KEY, algorithms=["HS256"])


def token_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        token = None
        auth_header = request.headers.get("Authorization", "")
        if auth_header.startswith("Bearer "):
            token = auth_header.split(" ", 1)[1].strip()
        elif request.args.get("token"):
            token = request.args.get("token", "").strip()

        if not token:
            return jsonify({"error": "Authentication token is missing."}), 401

        try:
            payload = decode_token(token)
            user_record = aws_service.db_get_item(
                Config.AWS_DYNAMODB_USERS_TABLE, "user_id", payload["sub"]
            )
            if not user_record:
                return jsonify({"error": "Account no longer exists."}), 401
            if user_record.get("is_disabled"):
                return jsonify({"error": "This account has been suspended by an administrator."}), 403

            g.current_user = {
                "user_id": user_record["user_id"],
                "email": user_record["email"],
                "full_name": user_record.get("full_name", "User"),
                "role": user_record.get("role", "Analyst"),
                "is_admin": user_record.get("role", "").lower() == "admin" or bool(user_record.get("is_admin")),
            }
        except jwt.ExpiredSignatureError:
            return jsonify({"error": "Session expired. Please log in again."}), 401
        except jwt.InvalidTokenError:
            return jsonify({"error": "Invalid authentication token."}), 401

        return f(*args, **kwargs)

    return decorated


def admin_required(f):
    @wraps(f)
    @token_required
    def decorated(*args, **kwargs):
        if not g.current_user.get("is_admin"):
            return jsonify({"error": "Administrator privileges required."}), 403
        return f(*args, **kwargs)

    return decorated
