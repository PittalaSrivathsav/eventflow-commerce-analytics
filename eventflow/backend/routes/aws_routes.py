from flask import Blueprint, jsonify, request
from config import Config
from services.aws_service import aws_service
from utils.auth_middleware import token_required

aws_bp = Blueprint("aws", __name__, url_prefix="/api/aws")


@aws_bp.route("/status", methods=["GET"])
@token_required
def get_aws_status():
    return jsonify(aws_service.get_full_status()), 200


@aws_bp.route("/s3", methods=["GET"])
@token_required
def get_s3_status():
    return jsonify(aws_service.get_s3_status()), 200


@aws_bp.route("/dynamodb", methods=["GET"])
@token_required
def get_dynamodb_status():
    return jsonify(aws_service.get_dynamodb_status()), 200


@aws_bp.route("/ec2", methods=["GET"])
@token_required
def get_ec2_status():
    return jsonify(aws_service.get_ec2_status()), 200


@aws_bp.route("/config", methods=["PUT"])
@token_required
def update_aws_config():
    data = request.get_json(silent=True) or {}
    if data.get("aws_region"):
        Config.AWS_REGION = data["aws_region"].strip()
    if data.get("s3_bucket"):
        Config.AWS_S3_BUCKET = data["s3_bucket"].strip()
    if data.get("dynamodb_table"):
        Config.AWS_DYNAMODB_ANALYSES_TABLE = data["dynamodb_table"].strip()
    if data.get("storage_mode") in ("auto", "aws", "local"):
        Config.STORAGE_MODE = data["storage_mode"]

    aws_service.refresh_mode()
    return jsonify({
        "message": "AWS runtime configuration updated.",
        "status": aws_service.get_full_status(),
    }), 200
