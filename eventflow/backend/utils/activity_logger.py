import uuid
from datetime import datetime, timezone
from typing import Optional
from config import Config
from services.aws_service import aws_service


def log_user_activity(
    user_id: str,
    email: str,
    full_name: str,
    action: str,
    details: str = "",
    status: str = "Success",
) -> None:
    """Persist user activity audit logs for the Admin Monitor."""
    try:
        item = {
            "log_id": str(uuid.uuid4()),
            "user_id": user_id,
            "email": email,
            "full_name": full_name,
            "action": action,
            "details": details,
            "status": status,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }
        aws_service.db_put_item(Config.AWS_DYNAMODB_ACTIVITY_TABLE, "log_id", item)
    except Exception:
        pass
