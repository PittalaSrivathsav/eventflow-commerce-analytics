"""
AWS Lambda Handler for EventFlow Commerce Analytics.
Deploy this function as `EventFlow_Processor` with an IAM role granting S3 read,
DynamoDB write, and CloudWatch Logs permissions.
"""
import json
import boto3
from processors.event_processor import analyze_dataset, validate_dataset


def lambda_handler(event, context):
    bucket = event.get("bucket")
    key = event.get("s3_key")
    file_type = event.get("file_type", "json")
    filters = event.get("filters") or {}

    s3 = boto3.client("s3")
    obj = s3.get_object(Bucket=bucket, Key=key)
    file_bytes = obj["Body"].read()

    report, clean_df = validate_dataset(file_bytes, file_type)
    results = analyze_dataset(
        clean_df,
        category=filters.get("category"),
        event_type=filters.get("event_type"),
        status=filters.get("status"),
        start_date=filters.get("start_date"),
        end_date=filters.get("end_date"),
        group_by=filters.get("group_by"),
    )

    print(json.dumps({
        "event": "eventflow_lambda_summary",
        "s3_key": key,
        "valid_records": report["valid_records"],
        "invalid_records": report["invalid_records"],
        "total_orders": results["summary"].get("total_orders", 0),
        "total_sales_revenue": results["summary"].get("total_sales_revenue", 0.0),
    }))

    return {
        "statusCode": 200,
        "validation": report,
        "results": results,
    }
