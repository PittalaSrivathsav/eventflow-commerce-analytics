import json
import os
import urllib.request
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any, Dict, List, Optional
import boto3
from botocore.config import Config as BotoConfig
from botocore.exceptions import BotoCoreError, ClientError, NoCredentialsError
from config import Config


def _to_dynamo(obj: Any) -> Any:
    if isinstance(obj, float):
        return Decimal(str(obj))
    if isinstance(obj, dict):
        return {k: _to_dynamo(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_to_dynamo(v) for v in obj]
    return obj


def _from_dynamo(obj: Any) -> Any:
    if isinstance(obj, Decimal):
        if obj % 1 == 0:
            return int(obj)
        return float(obj)
    if isinstance(obj, dict):
        return {k: _from_dynamo(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_from_dynamo(v) for v in obj]
    return obj


class AWSService:
    """
    Unified AWS integration using Boto3 (S3, DynamoDB, EC2/IAM) with transparent
    local development storage fallback when AWS credentials are unavailable.
    Never fabricates live AWS connection status.
    """

    def __init__(self):
        os.makedirs(Config.LOCAL_S3_DIR, exist_ok=True)
        os.makedirs(Config.LOCAL_DB_DIR, exist_ok=True)
        self._boto_config = BotoConfig(
            region_name=Config.AWS_REGION,
            connect_timeout=2,
            read_timeout=3,
            retries={"max_attempts": 1},
        )
        self._mode_cache: Optional[str] = None

    def _has_aws_credentials(self) -> bool:
        if Config.STORAGE_MODE == "local":
            return False
        try:
            sts = boto3.client("sts", config=self._boto_config)
            sts.get_caller_identity()
            return True
        except Exception:
            return False

    def is_aws_mode(self) -> bool:
        if Config.STORAGE_MODE == "local":
            return False
        if Config.STORAGE_MODE == "aws":
            return True
        if self._mode_cache is None:
            self._mode_cache = "aws" if self._has_aws_credentials() else "local"
        return self._mode_cache == "aws"

    def refresh_mode(self) -> str:
        self._mode_cache = None
        return "aws" if self.is_aws_mode() else "local"

    # ------------------------------------------------------------------
    # Infrastructure Status Checks (Honest, live probes)
    # ------------------------------------------------------------------
    def get_ec2_status(self) -> Dict[str, Any]:
        """Check if running on an EC2 instance via IMDSv2/IMDSv1."""
        instance_id = None
        instance_type = None
        try:
            req_token = urllib.request.Request(
                "http://169.254.169.254/latest/api/token",
                method="PUT",
                headers={"X-aws-ec2-metadata-token-ttl-seconds": "60"},
            )
            with urllib.request.urlopen(req_token, timeout=0.4) as resp:
                token = resp.read().decode("utf-8")
            headers = {"X-aws-ec2-metadata-token": token}
            with urllib.request.urlopen(
                urllib.request.Request("http://169.254.169.254/latest/meta-data/instance-id", headers=headers),
                timeout=0.4,
            ) as r1:
                instance_id = r1.read().decode("utf-8")
            with urllib.request.urlopen(
                urllib.request.Request("http://169.254.169.254/latest/meta-data/instance-type", headers=headers),
                timeout=0.4,
            ) as r2:
                instance_type = r2.read().decode("utf-8")
            return {
                "service": "Amazon EC2",
                "status": "Connected",
                "instance_id": instance_id,
                "instance_state": "running",
                "instance_type": instance_type,
                "backend_status": "Operational (EC2 Hosted)",
                "message": "Flask & Pandas processing pipeline running on EC2.",
            }
        except Exception:
            return {
                "service": "Amazon EC2",
                "status": "Disconnected",
                "instance_id": "Not on EC2 (Local Host)",
                "instance_state": "local-dev",
                "instance_type": "Local Machine",
                "backend_status": "Operational (Local Flask Server)",
                "message": "EC2 metadata service unreachable. Running in local development environment.",
            }

    def get_iam_status(self) -> Dict[str, Any]:
        if Config.STORAGE_MODE == "local":
            return {
                "service": "AWS IAM",
                "status": "Configuration required",
                "role_name": "None (Local Mode)",
                "permission_status": "Local Development Mode",
                "access_configuration": "STORAGE_MODE=local",
                "message": "Using local storage mode. Configure IAM instance profile or AWS credentials to enable AWS.",
            }
        try:
            sts = boto3.client("sts", config=self._boto_config)
            ident = sts.get_caller_identity()
            arn = ident.get("Arn", "")
            account = ident.get("Account", "")
            role_name = arn.split("/")[-1] if "/" in arn else arn
            return {
                "service": "AWS IAM",
                "status": "Connected",
                "role_name": role_name,
                "account_id": account,
                "permission_status": "Verified via STS",
                "access_configuration": "IAM Credentials / Instance Profile Active",
                "message": f"Authenticated as {role_name}.",
            }
        except NoCredentialsError:
            return {
                "service": "AWS IAM",
                "status": "Configuration required",
                "role_name": "Unconfigured",
                "permission_status": "No Credentials Found",
                "access_configuration": "Missing IAM Role / Credentials",
                "message": "No AWS credentials or EC2 IAM instance profile found. Running in Local Development Mode.",
            }
        except Exception as exc:
            return {
                "service": "AWS IAM",
                "status": "Error",
                "role_name": "Error",
                "permission_status": "Verification Failed",
                "access_configuration": "Check IAM Policy",
                "message": str(exc),
            }

    def get_s3_status(self) -> Dict[str, Any]:
        local_files = self._list_local_s3()
        if not self.is_aws_mode():
            return {
                "service": "Amazon S3",
                "status": "Disconnected" if Config.STORAGE_MODE != "local" else "Configuration required",
                "bucket_name": Config.AWS_S3_BUCKET,
                "storage_status": "Local Development Storage",
                "file_count": len(local_files),
                "files": local_files,
                "message": "AWS credentials unavailable. Storing datasets in local S3 mirror directory.",
            }
        try:
            s3 = boto3.client("s3", config=self._boto_config)
            s3.head_bucket(Bucket=Config.AWS_S3_BUCKET)
            resp = s3.list_objects_v2(Bucket=Config.AWS_S3_BUCKET, MaxKeys=100)
            contents = resp.get("Contents", [])
            files = [
                {
                    "key": obj["Key"],
                    "size": obj["Size"],
                    "last_modified": obj["LastModified"].isoformat(),
                }
                for obj in contents
            ]
            return {
                "service": "Amazon S3",
                "status": "Connected",
                "bucket_name": Config.AWS_S3_BUCKET,
                "storage_status": "S3 Bucket Accessible",
                "file_count": len(files),
                "files": files,
                "message": f"Connected to S3 bucket '{Config.AWS_S3_BUCKET}'.",
            }
        except ClientError as exc:
            return {
                "service": "Amazon S3",
                "status": "Error",
                "bucket_name": Config.AWS_S3_BUCKET,
                "storage_status": "Bucket Error",
                "file_count": 0,
                "files": [],
                "message": exc.response.get("Error", {}).get("Message", str(exc)),
            }
        except Exception as exc:
            return {
                "service": "Amazon S3",
                "status": "Error",
                "bucket_name": Config.AWS_S3_BUCKET,
                "storage_status": "Connection Error",
                "file_count": 0,
                "files": [],
                "message": str(exc),
            }

    def get_dynamodb_status(self) -> Dict[str, Any]:
        local_datasets = self._load_local_table(Config.AWS_DYNAMODB_DATASETS_TABLE)
        local_analyses = self._load_local_table(Config.AWS_DYNAMODB_ANALYSES_TABLE)
        if not self.is_aws_mode():
            return {
                "service": "Amazon DynamoDB",
                "status": "Disconnected" if Config.STORAGE_MODE != "local" else "Configuration required",
                "table_name": Config.AWS_DYNAMODB_ANALYSES_TABLE,
                "datasets_table": Config.AWS_DYNAMODB_DATASETS_TABLE,
                "connection_status": "Local JSON Store (Fallback)",
                "stored_records": len(local_analyses) + len(local_datasets),
                "analyses_count": len(local_analyses),
                "datasets_count": len(local_datasets),
                "message": "Using local development database because AWS credentials are unavailable.",
            }
        try:
            ddb = boto3.client("dynamodb", config=self._boto_config)
            desc_analyses = ddb.describe_table(TableName=Config.AWS_DYNAMODB_ANALYSES_TABLE)
            desc_datasets = ddb.describe_table(TableName=Config.AWS_DYNAMODB_DATASETS_TABLE)
            a_count = desc_analyses["Table"].get("ItemCount", 0)
            d_count = desc_datasets["Table"].get("ItemCount", 0)
            return {
                "service": "Amazon DynamoDB",
                "status": "Connected",
                "table_name": Config.AWS_DYNAMODB_ANALYSES_TABLE,
                "datasets_table": Config.AWS_DYNAMODB_DATASETS_TABLE,
                "connection_status": desc_analyses["Table"].get("TableStatus", "ACTIVE"),
                "stored_records": a_count + d_count,
                "analyses_count": a_count,
                "datasets_count": d_count,
                "message": f"Connected to DynamoDB tables in {Config.AWS_REGION}.",
            }
        except ClientError as exc:
            return {
                "service": "Amazon DynamoDB",
                "status": "Error",
                "table_name": Config.AWS_DYNAMODB_ANALYSES_TABLE,
                "datasets_table": Config.AWS_DYNAMODB_DATASETS_TABLE,
                "connection_status": "Table Error",
                "stored_records": 0,
                "message": exc.response.get("Error", {}).get("Message", str(exc)),
            }
        except Exception as exc:
            return {
                "service": "Amazon DynamoDB",
                "status": "Error",
                "table_name": Config.AWS_DYNAMODB_ANALYSES_TABLE,
                "datasets_table": Config.AWS_DYNAMODB_DATASETS_TABLE,
                "connection_status": "Connection Error",
                "stored_records": 0,
                "message": str(exc),
            }

    def get_cloudwatch_status(self) -> Dict[str, Any]:
        if not self.is_aws_mode():
            return {
                "service": "Amazon CloudWatch",
                "status": "Disconnected" if Config.STORAGE_MODE != "local" else "Configuration required",
                "log_group": Config.AWS_CLOUDWATCH_LOG_GROUP,
                "logging_status": "Local Application Logger",
                "message": "CloudWatch Logs inactive in local mode. Processing summaries are logged locally.",
            }
        try:
            logs = boto3.client("logs", config=self._boto_config)
            resp = logs.describe_log_groups(logGroupNamePrefix=Config.AWS_CLOUDWATCH_LOG_GROUP, limit=1)
            found = len(resp.get("logGroups", [])) > 0
            return {
                "service": "Amazon CloudWatch",
                "status": "Connected" if found else "Configuration required",
                "log_group": Config.AWS_CLOUDWATCH_LOG_GROUP,
                "logging_status": "CloudWatch Logs Active" if found else "Log Group Missing",
                "message": f"Connected to CloudWatch log group '{Config.AWS_CLOUDWATCH_LOG_GROUP}'." if found else "Create log group to stream summaries.",
            }
        except Exception as exc:
            return {
                "service": "Amazon CloudWatch",
                "status": "Error",
                "log_group": Config.AWS_CLOUDWATCH_LOG_GROUP,
                "logging_status": "Connection Error",
                "message": str(exc),
            }

    def get_lambda_status(self) -> Dict[str, Any]:
        if not self.is_aws_mode():
            return {
                "service": "AWS Lambda",
                "status": "Disconnected" if Config.STORAGE_MODE != "local" else "Configuration required",
                "function_name": Config.AWS_LAMBDA_FUNCTION_NAME,
                "runtime": "Python 3.12 (Local Fallback)",
                "execution_status": "Local Python Processor",
                "message": "Running validation & aggregation locally via Python/Pandas.",
            }
        try:
            lam = boto3.client("lambda", config=self._boto_config)
            resp = lam.get_function(FunctionName=Config.AWS_LAMBDA_FUNCTION_NAME)
            cfg = resp.get("Configuration", {})
            return {
                "service": "AWS Lambda",
                "status": "Connected",
                "function_name": cfg.get("FunctionName", Config.AWS_LAMBDA_FUNCTION_NAME),
                "runtime": cfg.get("Runtime", "python3.12"),
                "execution_status": cfg.get("State", "Active"),
                "message": f"Lambda function '{Config.AWS_LAMBDA_FUNCTION_NAME}' is active.",
            }
        except Exception as exc:
            return {
                "service": "AWS Lambda",
                "status": "Error",
                "function_name": Config.AWS_LAMBDA_FUNCTION_NAME,
                "runtime": "Python",
                "execution_status": "Unavailable",
                "message": str(exc),
            }

    def log_processing_summary(self, summary_payload: Dict[str, Any]) -> None:
        """Log processing summary to Amazon CloudWatch Logs in AWS mode, or Python logger locally."""
        import logging
        logger = logging.getLogger("eventflow.cloudwatch")
        logger.info("Processing summary: %s", json.dumps(summary_payload))
        if not self.is_aws_mode():
            return
        try:
            logs = boto3.client("logs", config=self._boto_config)
            stream_name = datetime.now(timezone.utc).strftime("%Y-%m-%d")
            try:
                logs.create_log_group(logGroupName=Config.AWS_CLOUDWATCH_LOG_GROUP)
            except Exception:
                pass
            try:
                logs.create_log_stream(logGroupName=Config.AWS_CLOUDWATCH_LOG_GROUP, logStreamName=stream_name)
            except Exception:
                pass
            logs.put_log_events(
                logGroupName=Config.AWS_CLOUDWATCH_LOG_GROUP,
                logStreamName=stream_name,
                logEvents=[{
                    "timestamp": int(datetime.now(timezone.utc).timestamp() * 1000),
                    "message": json.dumps(summary_payload),
                }],
            )
        except Exception as exc:
            logger.warning("CloudWatch log push skipped: %s", exc)

    def get_full_status(self) -> Dict[str, Any]:
        mode = "aws" if self.is_aws_mode() else "local"
        return {
            "mode": mode,
            "mode_label": "AWS Production Mode" if mode == "aws" else "Local Development Mode",
            "region": Config.AWS_REGION,
            "ec2": self.get_ec2_status(),
            "s3": self.get_s3_status(),
            "lambda": self.get_lambda_status(),
            "dynamodb": self.get_dynamodb_status(),
            "iam": self.get_iam_status(),
            "cloudwatch": self.get_cloudwatch_status(),
            "checked_at": datetime.now(timezone.utc).isoformat(),
        }

    # ------------------------------------------------------------------
    # S3 Operations
    # ------------------------------------------------------------------
    def _local_s3_path(self, key: str) -> str:
        safe_key = key.lstrip("/").replace("..", "")
        full_path = os.path.join(Config.LOCAL_S3_DIR, safe_key)
        os.makedirs(os.path.dirname(full_path), exist_ok=True)
        return full_path

    def _list_local_s3(self) -> List[Dict[str, Any]]:
        files = []
        for root, _, filenames in os.walk(Config.LOCAL_S3_DIR):
            for fname in filenames:
                fpath = os.path.join(root, fname)
                rel = os.path.relpath(fpath, Config.LOCAL_S3_DIR).replace("\\", "/")
                stat = os.stat(fpath)
                files.append({
                    "key": rel,
                    "size": stat.st_size,
                    "last_modified": datetime.fromtimestamp(stat.st_mtime, tz=timezone.utc).isoformat(),
                })
        return files

    def s3_upload_file(self, key: str, data_bytes: bytes, content_type: str = "application/octet-stream") -> Dict[str, Any]:
        if self.is_aws_mode():
            s3 = boto3.client("s3", config=self._boto_config)
            s3.put_object(
                Bucket=Config.AWS_S3_BUCKET,
                Key=key,
                Body=data_bytes,
                ContentType=content_type,
            )
            return {
                "storage": "s3",
                "bucket": Config.AWS_S3_BUCKET,
                "key": key,
                "uri": f"s3://{Config.AWS_S3_BUCKET}/{key}",
            }
        else:
            path = self._local_s3_path(key)
            with open(path, "wb") as f:
                f.write(data_bytes)
            return {
                "storage": "local",
                "bucket": Config.AWS_S3_BUCKET,
                "key": key,
                "uri": f"local-s3://{Config.AWS_S3_BUCKET}/{key}",
            }

    def s3_download_file(self, key: str) -> bytes:
        if self.is_aws_mode():
            s3 = boto3.client("s3", config=self._boto_config)
            resp = s3.get_object(Bucket=Config.AWS_S3_BUCKET, Key=key)
            return resp["Body"].read()
        else:
            path = self._local_s3_path(key)
            if not os.path.exists(path):
                raise FileNotFoundError(f"Dataset file '{key}' not found in local storage.")
            with open(path, "rb") as f:
                return f.read()

    def s3_delete_file(self, key: str) -> None:
        if self.is_aws_mode():
            s3 = boto3.client("s3", config=self._boto_config)
            s3.delete_object(Bucket=Config.AWS_S3_BUCKET, Key=key)
        else:
            path = self._local_s3_path(key)
            if os.path.exists(path):
                os.remove(path)

    # ------------------------------------------------------------------
    # DynamoDB Operations (with local JSON table fallback)
    # ------------------------------------------------------------------
    def _local_table_path(self, table_name: str) -> str:
        return os.path.join(Config.LOCAL_DB_DIR, f"{table_name}.json")

    def _load_local_table(self, table_name: str) -> Dict[str, Dict[str, Any]]:
        path = self._local_table_path(table_name)
        if not os.path.exists(path):
            return {}
        try:
            with open(path, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            return {}

    def _save_local_table(self, table_name: str, data: Dict[str, Dict[str, Any]]) -> None:
        path = self._local_table_path(table_name)
        with open(path, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2)

    def db_put_item(self, table_name: str, pk_field: str, item: Dict[str, Any]) -> None:
        if self.is_aws_mode():
            ddb = boto3.resource("dynamodb", config=self._boto_config)
            table = ddb.Table(table_name)
            table.put_item(Item=_to_dynamo(item))
        else:
            data = self._load_local_table(table_name)
            pk_val = str(item[pk_field])
            data[pk_val] = item
            self._save_local_table(table_name, data)

    def db_get_item(self, table_name: str, pk_field: str, pk_val: str) -> Optional[Dict[str, Any]]:
        if self.is_aws_mode():
            ddb = boto3.resource("dynamodb", config=self._boto_config)
            table = ddb.Table(table_name)
            resp = table.get_item(Key={pk_field: pk_val})
            item = resp.get("Item")
            return _from_dynamo(item) if item else None
        else:
            data = self._load_local_table(table_name)
            return data.get(str(pk_val))

    def db_scan_all(self, table_name: str) -> List[Dict[str, Any]]:
        if self.is_aws_mode():
            ddb = boto3.resource("dynamodb", config=self._boto_config)
            table = ddb.Table(table_name)
            resp = table.scan()
            items = resp.get("Items", [])
            return [_from_dynamo(i) for i in items]
        else:
            data = self._load_local_table(table_name)
            return list(data.values())

    def db_query_by_user(self, table_name: str, user_id: str) -> List[Dict[str, Any]]:
        items = self.db_scan_all(table_name)
        return [i for i in items if i.get("user_id") == user_id]

    def db_delete_item(self, table_name: str, pk_field: str, pk_val: str) -> None:
        if self.is_aws_mode():
            ddb = boto3.resource("dynamodb", config=self._boto_config)
            table = ddb.Table(table_name)
            table.delete_item(Key={pk_field: pk_val})
        else:
            data = self._load_local_table(table_name)
            if str(pk_val) in data:
                del data[str(pk_val)]
                self._save_local_table(table_name, data)


aws_service = AWSService()
