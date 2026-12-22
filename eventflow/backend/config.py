import os
from dotenv import load_dotenv

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.dirname(BASE_DIR)

# Load .env from project root or backend directory
load_dotenv(os.path.join(PROJECT_ROOT, ".env"))
load_dotenv(os.path.join(BASE_DIR, ".env"))


class Config:
    SECRET_KEY = os.environ.get("SECRET_KEY", "eventflow-dev-secret-key-change-in-prod")
    JWT_SECRET_KEY = os.environ.get("JWT_SECRET_KEY", "eventflow-jwt-secret-change-in-prod")
    JWT_EXPIRATION_HOURS = int(os.environ.get("JWT_EXPIRATION_HOURS", "24"))

    STORAGE_MODE = os.environ.get("STORAGE_MODE", "auto").lower()  # 'auto', 'aws', 'local'

    GOOGLE_CLIENT_ID = os.environ.get("GOOGLE_CLIENT_ID", "").strip()

    AWS_REGION = os.environ.get("AWS_REGION", "ap-south-1")
    AWS_S3_BUCKET = os.environ.get("AWS_S3_BUCKET", "eventflow-datasets-vasu-2026")
    AWS_DYNAMODB_DATASETS_TABLE = os.environ.get("AWS_DYNAMODB_DATASETS_TABLE", "EventFlow_Datasets")
    AWS_DYNAMODB_ANALYSES_TABLE = os.environ.get("AWS_DYNAMODB_ANALYSES_TABLE", "EventFlow_Analyses")
    AWS_DYNAMODB_USERS_TABLE = os.environ.get("AWS_DYNAMODB_USERS_TABLE", "EventFlow_Users")
    AWS_DYNAMODB_ACTIVITY_TABLE = os.environ.get("AWS_DYNAMODB_ACTIVITY_TABLE", "EventFlow_ActivityLogs")
    AWS_LAMBDA_FUNCTION_NAME = os.environ.get("AWS_LAMBDA_FUNCTION_NAME", "EventFlow_Processor")
    AWS_CLOUDWATCH_LOG_GROUP = os.environ.get("AWS_CLOUDWATCH_LOG_GROUP", "/aws/eventflow/commerce-analytics")

    LOCAL_STORAGE_DIR = os.path.join(BASE_DIR, "local_storage")
    LOCAL_S3_DIR = os.path.join(LOCAL_STORAGE_DIR, "s3")
    LOCAL_DB_DIR = os.path.join(LOCAL_STORAGE_DIR, "db")
    SAMPLE_DATA_DIR = os.path.join(PROJECT_ROOT, "sample_data")

    MAX_CONTENT_LENGTH = 50 * 1024 * 1024  # 50 MB max upload
