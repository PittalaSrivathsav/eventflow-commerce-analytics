import os
import uuid
from datetime import datetime, timezone
from flask import Blueprint, Response, g, jsonify, request, send_file
from werkzeug.utils import secure_filename
from config import Config
from processors.event_processor import analyze_dataset, validate_dataset
from services.aws_service import aws_service
from utils.activity_logger import log_user_activity
from utils.auth_middleware import token_required
from utils.report_generator import generate_csv_report, generate_json_report, generate_pdf_report

dataset_bp = Blueprint("datasets", __name__, url_prefix="/api/datasets")


def _detect_file_type(filename: str) -> str:
    ext = os.path.splitext(filename)[1].lower().lstrip(".")
    if ext not in ("csv", "json"):
        raise ValueError("Unsupported file format. Please upload a .csv or .json file.")
    return ext


@dataset_bp.route("/sample", methods=["GET"])
def download_sample_dataset():
    variant = (request.args.get("type") or "ecommerce").lower()
    if variant == "null_test":
        fname = "ecommerce_null_test.json"
        dl_name = "eventflow_null_test_events.json"
    else:
        fname = "ecommerce_events.json"
        dl_name = "eventflow_ecommerce_events.json"
    sample_path = os.path.join(Config.SAMPLE_DATA_DIR, fname)
    if not os.path.exists(sample_path):
        return jsonify({"error": "Sample dataset not found."}), 404
    return send_file(sample_path, as_attachment=True, download_name=dl_name, mimetype="application/json")


@dataset_bp.route("/validate", methods=["POST"])
@token_required
def validate_uploaded_file():
    if "file" not in request.files:
        return jsonify({"error": "No file provided."}), 400
    file = request.files["file"]
    if not file.filename:
        return jsonify({"error": "No file selected."}), 400

    try:
        file_type = _detect_file_type(file.filename)
        file_bytes = file.read()
        if not file_bytes:
            return jsonify({"error": "Uploaded file is empty."}), 400
        report, _ = validate_dataset(file_bytes, file_type)
        return jsonify({
            "file_name": secure_filename(file.filename),
            "file_type": file_type.upper(),
            "file_size": len(file_bytes),
            "validation": report,
        }), 200
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400
    except Exception as exc:
        return jsonify({"error": f"Failed to parse dataset: {str(exc)}"}), 400


@dataset_bp.route("/upload", methods=["POST"])
@token_required
def upload_dataset():
    if "file" not in request.files:
        return jsonify({"error": "No file provided."}), 400
    file = request.files["file"]
    if not file.filename:
        return jsonify({"error": "No file selected."}), 400

    dataset_name = (request.form.get("dataset_name") or "").strip()
    if not dataset_name:
        dataset_name = os.path.splitext(secure_filename(file.filename))[0]

    try:
        file_type = _detect_file_type(file.filename)
        file_bytes = file.read()
        if not file_bytes:
            return jsonify({"error": "Uploaded file is empty."}), 400

        report, clean_df = validate_dataset(file_bytes, file_type)
        if report["valid_records"] == 0:
            return jsonify({
                "error": "Dataset contains zero valid event records. Please fix the errors before uploading.",
                "validation": report,
            }), 400

        dataset_id = str(uuid.uuid4())
        user_id = g.current_user["user_id"]
        safe_name = secure_filename(file.filename)
        s3_key = f"datasets/{user_id}/{dataset_id}_{safe_name}"
        content_type = "text/csv" if file_type == "csv" else "application/json"

        s3_info = aws_service.s3_upload_file(s3_key, file_bytes, content_type=content_type)

        now = datetime.now(timezone.utc).isoformat()
        dataset_item = {
            "dataset_id": dataset_id,
            "user_id": user_id,
            "dataset_name": dataset_name,
            "file_name": safe_name,
            "file_type": file_type.upper(),
            "file_size": len(file_bytes),
            "s3_key": s3_key,
            "s3_uri": s3_info["uri"],
            "storage_mode": s3_info["storage"],
            "total_records": report["total_records"],
            "valid_records": report["valid_records"],
            "invalid_records": report["invalid_records"],
            "existing_nulls": report.get("existing_nulls", 0),
            "added_nulls": report.get("added_nulls", 0),
            "total_nulls": report.get("total_nulls", 0),
            "missing_fields": report["missing_fields"],
            "validation_status": report["validation_status"],
            "processing_status": "Processed",
            "uploaded_at": now,
        }
        aws_service.db_put_item(Config.AWS_DYNAMODB_DATASETS_TABLE, "dataset_id", dataset_item)

        # Automatically run an initial full analysis and store in DynamoDB / local DB
        analysis_results = analyze_dataset(clean_df)
        analysis_id = str(uuid.uuid4())
        analysis_item = {
            "analysis_id": analysis_id,
            "dataset_id": dataset_id,
            "dataset_name": dataset_name,
            "user_id": user_id,
            "filters": {
                "category": "All",
                "event_type": "All",
                "status": "All",
                "start_date": None,
                "end_date": None,
                "group_by": ["category", "event_type", "status", "hour", "day"],
            },
            "results": analysis_results,
            "created_at": now,
        }
        aws_service.db_put_item(Config.AWS_DYNAMODB_ANALYSES_TABLE, "analysis_id", analysis_item)
        aws_service.log_processing_summary({
            "action": "dataset_upload_and_analyze",
            "user_id": user_id,
            "dataset_id": dataset_id,
            "dataset_name": dataset_name,
            "valid_records": report["valid_records"],
            "invalid_records": report["invalid_records"],
            "total_nulls": report.get("total_nulls", 0),
            "total_orders": analysis_results["summary"].get("total_orders", 0),
            "total_sales_revenue": analysis_results["summary"].get("total_sales_revenue", 0.0),
        })
        log_user_activity(
            user_id,
            g.current_user["email"],
            g.current_user["full_name"],
            "dataset_upload",
            f"Uploaded '{dataset_name}' ({report['valid_records']} valid / {report['total_records']} total, {report.get('total_nulls', 0)} nulls)",
        )

        return jsonify({
            "message": f"Dataset '{dataset_name}' uploaded and processed successfully.",
            "dataset": dataset_item,
            "initial_analysis_id": analysis_id,
            "validation": report,
        }), 201
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400
    except Exception as exc:
        return jsonify({"error": f"Upload failed: {str(exc)}"}), 500


@dataset_bp.route("", methods=["GET"])
@token_required
def list_datasets():
    user_id = g.current_user["user_id"]
    items = aws_service.db_query_by_user(Config.AWS_DYNAMODB_DATASETS_TABLE, user_id)
    items.sort(key=lambda x: x.get("uploaded_at", ""), reverse=True)
    return jsonify({"datasets": items}), 200


@dataset_bp.route("/<dataset_id>", methods=["GET"])
@token_required
def get_dataset(dataset_id: str):
    item = aws_service.db_get_item(Config.AWS_DYNAMODB_DATASETS_TABLE, "dataset_id", dataset_id)
    if not item or item.get("user_id") != g.current_user["user_id"]:
        return jsonify({"error": "Dataset not found."}), 404

    analyses = [
        a for a in aws_service.db_query_by_user(Config.AWS_DYNAMODB_ANALYSES_TABLE, g.current_user["user_id"])
        if a.get("dataset_id") == dataset_id
    ]
    analyses.sort(key=lambda x: x.get("created_at", ""), reverse=True)

    return jsonify({"dataset": item, "analyses": analyses}), 200


@dataset_bp.route("/<dataset_id>/download", methods=["GET"])
@token_required
def download_dataset(dataset_id: str):
    item = aws_service.db_get_item(Config.AWS_DYNAMODB_DATASETS_TABLE, "dataset_id", dataset_id)
    if not item or item.get("user_id") != g.current_user["user_id"]:
        return jsonify({"error": "Dataset not found."}), 404

    try:
        file_bytes = aws_service.s3_download_file(item["s3_key"])
        mime = "text/csv" if item.get("file_type") == "CSV" else "application/json"
        return Response(
            file_bytes,
            mimetype=mime,
            headers={"Content-Disposition": f"attachment; filename={item.get('file_name', 'dataset.json')}"},
        )
    except FileNotFoundError as exc:
        return jsonify({"error": str(exc)}), 404


@dataset_bp.route("/<dataset_id>/report", methods=["GET"])
@token_required
def download_dataset_report(dataset_id: str):
    item = aws_service.db_get_item(Config.AWS_DYNAMODB_DATASETS_TABLE, "dataset_id", dataset_id)
    if not item or item.get("user_id") != g.current_user["user_id"]:
        return jsonify({"error": "Dataset not found."}), 404

    analyses = [
        a for a in aws_service.db_query_by_user(Config.AWS_DYNAMODB_ANALYSES_TABLE, g.current_user["user_id"])
        if a.get("dataset_id") == dataset_id
    ]
    analyses.sort(key=lambda x: x.get("created_at", ""), reverse=True)
    if not analyses:
        return jsonify({"error": "No analysis found for this dataset."}), 404

    latest = analyses[0]
    fmt = (request.args.get("format") or "csv").lower()
    safe_name = item.get("dataset_name", "report").replace(" ", "_").lower()

    if fmt == "csv":
        content = generate_csv_report(latest)
        return Response(
            content,
            mimetype="text/csv",
            headers={"Content-Disposition": f"attachment; filename=eventflow_{safe_name}_report.csv"},
        )
    elif fmt == "json":
        content = generate_json_report(latest)
        return Response(
            content,
            mimetype="application/json",
            headers={"Content-Disposition": f"attachment; filename=eventflow_{safe_name}_report.json"},
        )
    elif fmt == "pdf":
        content = generate_pdf_report(latest)
        return Response(
            content,
            mimetype="application/pdf",
            headers={"Content-Disposition": f"attachment; filename=eventflow_{safe_name}_report.pdf"},
        )
    return jsonify({"error": "Unsupported format. Use csv, json, or pdf."}), 400


@dataset_bp.route("/<dataset_id>", methods=["DELETE"])
@token_required
def delete_dataset(dataset_id: str):
    item = aws_service.db_get_item(Config.AWS_DYNAMODB_DATASETS_TABLE, "dataset_id", dataset_id)
    if not item or item.get("user_id") != g.current_user["user_id"]:
        return jsonify({"error": "Dataset not found."}), 404

    aws_service.s3_delete_file(item["s3_key"])
    aws_service.db_delete_item(Config.AWS_DYNAMODB_DATASETS_TABLE, "dataset_id", dataset_id)

    # Also remove associated analyses
    analyses = aws_service.db_query_by_user(Config.AWS_DYNAMODB_ANALYSES_TABLE, g.current_user["user_id"])
    for a in analyses:
        if a.get("dataset_id") == dataset_id:
            aws_service.db_delete_item(Config.AWS_DYNAMODB_ANALYSES_TABLE, "analysis_id", a["analysis_id"])

    log_user_activity(
        g.current_user["user_id"],
        g.current_user["email"],
        g.current_user["full_name"],
        "dataset_delete",
        f"Deleted dataset '{item.get('dataset_name')}'",
    )
    return jsonify({"message": "Dataset and associated analyses deleted."}), 200
