from collections import defaultdict
from flask import Blueprint, g, jsonify
from config import Config
from services.aws_service import aws_service
from utils.auth_middleware import token_required

dashboard_bp = Blueprint("dashboard", __name__, url_prefix="/api/dashboard")


def _get_latest_analyses_per_dataset(user_id: str):
    analyses = aws_service.db_query_by_user(Config.AWS_DYNAMODB_ANALYSES_TABLE, user_id)
    analyses.sort(key=lambda x: x.get("created_at", ""), reverse=True)
    latest_by_ds = {}
    for a in analyses:
        ds_id = a.get("dataset_id")
        if ds_id and ds_id not in latest_by_ds:
            latest_by_ds[ds_id] = a
    return list(latest_by_ds.values()), analyses


@dashboard_bp.route("/summary", methods=["GET"])
@token_required
def get_summary():
    user_id = g.current_user["user_id"]
    datasets = aws_service.db_query_by_user(Config.AWS_DYNAMODB_DATASETS_TABLE, user_id)
    latest_analyses, all_analyses = _get_latest_analyses_per_dataset(user_id)

    total_events = 0
    total_orders = 0
    total_sales_revenue = 0.0
    successful_payments = 0
    failed_payments = 0
    failed_payment_value = 0.0
    total_refunds = 0
    total_refund_value = 0.0
    products_viewed = 0
    add_to_cart_events = 0
    checkout_events = 0

    for a in latest_analyses:
        s = a.get("results", {}).get("summary", {})
        total_events += int(s.get("total_count", 0))
        total_orders += int(s.get("total_orders", 0))
        total_sales_revenue += float(s.get("total_sales_revenue", 0.0))
        successful_payments += int(s.get("successful_payments", 0))
        failed_payments += int(s.get("failed_payments", 0))
        failed_payment_value += float(s.get("failed_payment_value", 0.0))
        total_refunds += int(s.get("total_refunds", 0))
        total_refund_value += float(s.get("total_refund_value", 0.0))
        products_viewed += int(s.get("products_viewed", 0))
        add_to_cart_events += int(s.get("add_to_cart_events", 0))
        checkout_events += int(s.get("checkout_events", 0))

    avg_order_value = round(total_sales_revenue / total_orders, 2) if total_orders > 0 else 0.0
    net_revenue = round(total_sales_revenue - total_refund_value, 2)

    return jsonify({
        "total_events_processed": total_events,
        "total_datasets": len(datasets),
        "total_analyses": len(all_analyses),
        "total_orders": total_orders,
        "total_sales_revenue": round(total_sales_revenue, 2),
        "average_order_value": avg_order_value,
        "successful_payments": successful_payments,
        "failed_payments": failed_payments,
        "failed_payment_value": round(failed_payment_value, 2),
        "total_refunds": total_refunds,
        "total_refund_value": round(total_refund_value, 2),
        "net_revenue": net_revenue,
        "products_viewed": products_viewed,
        "add_to_cart_events": add_to_cart_events,
        "checkout_events": checkout_events,
    }), 200


@dashboard_bp.route("/charts", methods=["GET"])
@token_required
def get_charts():
    user_id = g.current_user["user_id"]
    latest_analyses, _ = _get_latest_analyses_per_dataset(user_id)

    cat_agg = defaultdict(lambda: {"count": 0, "total_value": 0.0, "revenue": 0.0, "orders": 0})
    status_agg = defaultdict(lambda: {"count": 0, "total_value": 0.0})
    order_status_agg = defaultdict(int)
    hour_agg = defaultdict(lambda: {"count": 0, "total_value": 0.0, "revenue": 0.0, "orders": 0, "hour": 0})
    day_agg = defaultdict(lambda: {"count": 0, "total_value": 0.0, "revenue": 0.0, "orders": 0})
    payment_agg = {"Success": {"count": 0, "value": 0.0}, "Failed": {"count": 0, "value": 0.0}}
    funnel_agg = {"Product View": 0, "Add to Cart": 0, "Checkout": 0, "Purchase": 0}

    for a in latest_analyses:
        res = a.get("results", {})
        for c in res.get("by_category", []):
            name = c["name"]
            cat_agg[name]["count"] += int(c.get("count", 0))
            cat_agg[name]["total_value"] += float(c.get("total_value", 0.0))
            cat_agg[name]["revenue"] += float(c.get("revenue", 0.0))
            cat_agg[name]["orders"] += int(c.get("orders", 0))
        for s in res.get("by_status", []):
            name = s["name"]
            status_agg[name]["count"] += int(s.get("count", 0))
            status_agg[name]["total_value"] += float(s.get("total_value", 0.0))
        for os_item in res.get("order_status_distribution", []):
            order_status_agg[os_item["name"]] += int(os_item.get("count", 0))
        for h in res.get("by_hour", []):
            iv = h["interval"]
            hour_agg[iv]["hour"] = int(h.get("hour", 0))
            hour_agg[iv]["count"] += int(h.get("count", 0))
            hour_agg[iv]["total_value"] += float(h.get("total_value", 0.0))
            hour_agg[iv]["revenue"] += float(h.get("revenue", 0.0))
            hour_agg[iv]["orders"] += int(h.get("orders", 0))
        for d in res.get("by_day", []):
            dt = d["date"]
            day_agg[dt]["count"] += int(d.get("count", 0))
            day_agg[dt]["total_value"] += float(d.get("total_value", 0.0))
            day_agg[dt]["revenue"] += float(d.get("revenue", 0.0))
            day_agg[dt]["orders"] += int(d.get("orders", 0))
        for p in res.get("payment_stats", []):
            pname = p.get("name")
            if pname in payment_agg:
                payment_agg[pname]["count"] += int(p.get("count", 0))
                payment_agg[pname]["value"] += float(p.get("value", 0.0))
        for f_item in res.get("funnel", []):
            st = f_item.get("stage")
            if st in funnel_agg:
                funnel_agg[st] += int(f_item.get("count", 0))

    by_category = [
        {
            "name": k,
            "count": v["count"],
            "orders": v["orders"],
            "revenue": round(v["revenue"], 2),
            "total_value": round(v["total_value"], 2),
            "average_value": round(v["total_value"] / v["count"], 2) if v["count"] else 0,
        }
        for k, v in sorted(cat_agg.items(), key=lambda x: (x[1]["revenue"], x[1]["count"]), reverse=True)
    ]

    by_status = [
        {
            "name": k,
            "count": v["count"],
            "total_value": round(v["total_value"], 2),
        }
        for k, v in sorted(status_agg.items(), key=lambda x: x[1]["count"], reverse=True)
    ]

    order_status_distribution = [
        {"name": k, "count": v}
        for k, v in sorted(order_status_agg.items(), key=lambda x: x[1], reverse=True)
    ]

    by_hour = [
        {
            "interval": k,
            "hour": v["hour"],
            "count": v["count"],
            "orders": v["orders"],
            "revenue": round(v["revenue"], 2),
            "total_value": round(v["total_value"], 2),
        }
        for k, v in sorted(hour_agg.items(), key=lambda x: x[1]["hour"])
    ]

    by_day = [
        {
            "date": k,
            "count": v["count"],
            "orders": v["orders"],
            "revenue": round(v["revenue"], 2),
            "total_value": round(v["total_value"], 2),
        }
        for k, v in sorted(day_agg.items(), key=lambda x: x[0])
    ]

    payment_stats = [
        {"name": "Success", "count": payment_agg["Success"]["count"], "value": round(payment_agg["Success"]["value"], 2)},
        {"name": "Failed", "count": payment_agg["Failed"]["count"], "value": round(payment_agg["Failed"]["value"], 2)},
    ]

    funnel = [
        {"stage": stage, "count": funnel_agg[stage]}
        for stage in ("Product View", "Add to Cart", "Checkout", "Purchase")
    ]

    return jsonify({
        "by_category": by_category,
        "by_status": by_status,
        "order_status_distribution": order_status_distribution,
        "by_hour": by_hour,
        "by_day": by_day,
        "payment_stats": payment_stats,
        "funnel": funnel,
    }), 200


@dashboard_bp.route("/activity", methods=["GET"])
@token_required
def get_activity():
    user_id = g.current_user["user_id"]
    datasets = aws_service.db_query_by_user(Config.AWS_DYNAMODB_DATASETS_TABLE, user_id)
    analyses = aws_service.db_query_by_user(Config.AWS_DYNAMODB_ANALYSES_TABLE, user_id)

    events = []
    for d in datasets:
        events.append({
            "id": d["dataset_id"],
            "type": "dataset_upload",
            "title": f"Uploaded {d.get('dataset_name', 'Dataset')}",
            "subtitle": f"{d.get('valid_records', 0)} valid / {d.get('total_records', 0)} total • {d.get('total_nulls', 0)} nulls",
            "status": d.get("processing_status", "Processed"),
            "timestamp": d.get("uploaded_at", ""),
        })

    for a in analyses[:15]:
        s = a.get("results", {}).get("summary", {})
        events.append({
            "id": a["analysis_id"],
            "type": "analysis_run",
            "title": f"Analyzed {a.get('dataset_name', 'Dataset')}",
            "subtitle": f"{s.get('total_orders', 0)} orders • Revenue ₹{s.get('total_sales_revenue', 0):,.2f}",
            "status": "Completed",
            "timestamp": a.get("created_at", ""),
        })

    events.sort(key=lambda x: x.get("timestamp", ""), reverse=True)
    return jsonify({"activity": events[:10]}), 200
