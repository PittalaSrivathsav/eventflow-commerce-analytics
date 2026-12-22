import uuid
from datetime import datetime, timezone
from flask import Blueprint, Response, g, jsonify, request
from config import Config
from processors.event_processor import analyze_dataset, validate_dataset
from services.aws_service import aws_service
from utils.activity_logger import log_user_activity
from utils.auth_middleware import token_required
from utils.report_generator import generate_csv_report, generate_json_report, generate_pdf_report

analysis_bp = Blueprint("analysis", __name__, url_prefix="/api/analysis")


@analysis_bp.route("/run", methods=["POST"])
@token_required
def run_analysis():
    data = request.get_json(silent=True) or {}
    dataset_id = data.get("dataset_id")
    if not dataset_id:
        return jsonify({"error": "dataset_id is required."}), 400

    dataset = aws_service.db_get_item(Config.AWS_DYNAMODB_DATASETS_TABLE, "dataset_id", dataset_id)
    if not dataset or dataset.get("user_id") != g.current_user["user_id"]:
        return jsonify({"error": "Dataset not found."}), 404

    try:
        file_bytes = aws_service.s3_download_file(dataset["s3_key"])
        _, clean_df = validate_dataset(file_bytes, dataset["file_type"])
    except Exception as exc:
        return jsonify({"error": f"Failed to load dataset for analysis: {str(exc)}"}), 500

    category = data.get("category") or "All"
    event_type = data.get("event_type") or "All"
    status = data.get("status") or "All"
    start_date = data.get("start_date") or None
    end_date = data.get("end_date") or None
    group_by = data.get("group_by") or ["category", "event_type", "status", "hour", "day"]
    save_history = data.get("save_history", True)

    results = analyze_dataset(
        clean_df,
        category=category,
        event_type=event_type,
        status=status,
        start_date=start_date,
        end_date=end_date,
        group_by=group_by,
    )

    analysis_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    analysis_item = {
        "analysis_id": analysis_id,
        "dataset_id": dataset_id,
        "dataset_name": dataset["dataset_name"],
        "user_id": g.current_user["user_id"],
        "filters": {
            "category": category,
            "event_type": event_type,
            "status": status,
            "start_date": start_date,
            "end_date": end_date,
            "group_by": group_by,
        },
        "results": results,
        "created_at": now,
    }

    if save_history:
        aws_service.db_put_item(Config.AWS_DYNAMODB_ANALYSES_TABLE, "analysis_id", analysis_item)
        aws_service.log_processing_summary({
            "action": "custom_analysis_run",
            "user_id": g.current_user["user_id"],
            "dataset_id": dataset_id,
            "analysis_id": analysis_id,
            "total_orders": results["summary"].get("total_orders", 0),
            "total_sales_revenue": results["summary"].get("total_sales_revenue", 0.0),
        })
        log_user_activity(
            g.current_user["user_id"],
            g.current_user["email"],
            g.current_user["full_name"],
            "analysis_run",
            f"Ran analysis on '{dataset['dataset_name']}' ({results['summary'].get('total_orders', 0)} orders)",
        )

    return jsonify({"analysis": analysis_item}), 200


@analysis_bp.route("", methods=["GET"])
@token_required
def list_analyses():
    items = aws_service.db_query_by_user(Config.AWS_DYNAMODB_ANALYSES_TABLE, g.current_user["user_id"])
    items.sort(key=lambda x: x.get("created_at", ""), reverse=True)
    return jsonify({"analyses": items}), 200


@analysis_bp.route("/<analysis_id>", methods=["GET"])
@token_required
def get_analysis(analysis_id: str):
    item = aws_service.db_get_item(Config.AWS_DYNAMODB_ANALYSES_TABLE, "analysis_id", analysis_id)
    if not item or item.get("user_id") != g.current_user["user_id"]:
        return jsonify({"error": "Analysis not found."}), 404
    return jsonify({"analysis": item}), 200


@analysis_bp.route("/<analysis_id>/export", methods=["GET"])
@token_required
def export_analysis(analysis_id: str):
    item = aws_service.db_get_item(Config.AWS_DYNAMODB_ANALYSES_TABLE, "analysis_id", analysis_id)
    if not item or item.get("user_id") != g.current_user["user_id"]:
        return jsonify({"error": "Analysis not found."}), 404

    fmt = (request.args.get("format") or "csv").lower()
    safe_name = item.get("dataset_name", "report").replace(" ", "_").lower()

    if fmt == "csv":
        content = generate_csv_report(item)
        return Response(
            content,
            mimetype="text/csv",
            headers={"Content-Disposition": f"attachment; filename=eventflow_{safe_name}_report.csv"},
        )
    elif fmt == "json":
        content = generate_json_report(item)
        return Response(
            content,
            mimetype="application/json",
            headers={"Content-Disposition": f"attachment; filename=eventflow_{safe_name}_report.json"},
        )
    elif fmt == "pdf":
        content = generate_pdf_report(item)
        return Response(
            content,
            mimetype="application/pdf",
            headers={"Content-Disposition": f"attachment; filename=eventflow_{safe_name}_report.pdf"},
        )
    else:
        return jsonify({"error": "Unsupported export format. Use csv, json, or pdf."}), 400
