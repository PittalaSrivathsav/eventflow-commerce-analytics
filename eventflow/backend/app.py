import logging
import os
from flask import Flask, jsonify
from flask_cors import CORS
from config import Config
from routes.admin_routes import admin_bp, ensure_admin_account
from routes.analysis_routes import analysis_bp
from routes.auth_routes import auth_bp
from routes.aws_routes import aws_bp
from routes.dashboard_routes import dashboard_bp
from routes.dataset_routes import dataset_bp
from routes.settings_routes import settings_bp

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("eventflow")


def create_app() -> Flask:
    app = Flask(__name__)
    app.config.from_object(Config)
    CORS(app, resources={r"/api/*": {"origins": "*"}})

    app.register_blueprint(auth_bp)
    app.register_blueprint(dataset_bp)
    app.register_blueprint(analysis_bp)
    app.register_blueprint(aws_bp)
    app.register_blueprint(dashboard_bp)
    app.register_blueprint(settings_bp)
    app.register_blueprint(admin_bp)

    ensure_admin_account()

    @app.route("/api/health", methods=["GET"])
    def health():
        return jsonify({"status": "ok", "service": "EventFlow Backend"}), 200

    @app.errorhandler(413)
    def file_too_large(e):
        return jsonify({"error": "File exceeds the 50 MB size limit."}), 413

    @app.errorhandler(404)
    def not_found(e):
        return jsonify({"error": "Endpoint not found."}), 404

    @app.errorhandler(500)
    def internal_error(e):
        logger.exception("Unhandled server error")
        return jsonify({"error": "An internal server error occurred."}), 500

    return app


app = create_app()

if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    debug = os.environ.get("FLASK_DEBUG", "1") == "1"
    logger.info("Starting EventFlow Flask backend on port %s", port)
    app.run(host="0.0.0.0", port=port, debug=debug)
