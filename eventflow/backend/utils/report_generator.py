import csv
import io
import json
from datetime import datetime, timezone
from typing import Any, Dict
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


def generate_csv_report(analysis: Dict[str, Any]) -> bytes:
    output = io.StringIO()
    writer = csv.writer(output)
    dataset_name = analysis.get("dataset_name", "Unknown Dataset")
    created_at = analysis.get("created_at", datetime.now(timezone.utc).isoformat())
    results = analysis.get("results", {})
    summary = results.get("summary", {})

    writer.writerow(["EventFlow Commerce Analytics Report"])
    writer.writerow(["Dataset Name", dataset_name])
    writer.writerow(["Generated At", created_at])
    writer.writerow(["Currency", "INR"])
    writer.writerow([])
    writer.writerow(["E-Commerce Business Summary"])
    writer.writerow(["Total Orders", summary.get("total_orders", 0)])
    writer.writerow(["Total Sales Revenue (INR)", summary.get("total_sales_revenue", 0.0)])
    writer.writerow(["Average Order Value (INR)", summary.get("average_order_value", 0.0)])
    writer.writerow(["Successful Payments", summary.get("successful_payments", 0)])
    writer.writerow(["Failed Payments", summary.get("failed_payments", 0)])
    writer.writerow(["Failed Payment Value (INR)", summary.get("failed_payment_value", 0.0)])
    writer.writerow(["Total Refunds", summary.get("total_refunds", 0)])
    writer.writerow(["Total Refund Value (INR)", summary.get("total_refund_value", 0.0)])
    writer.writerow(["Net Revenue (INR)", summary.get("net_revenue", 0.0)])
    writer.writerow(["Products Viewed", summary.get("products_viewed", 0)])
    writer.writerow(["Add to Cart Events", summary.get("add_to_cart_events", 0)])
    writer.writerow([])

    by_category = results.get("by_category", [])
    if by_category:
        writer.writerow(["Product Category Sales"])
        writer.writerow(["Category", "Events", "Orders", "Sales Revenue (INR)", "Total Value", "Avg Value", "Share (%)"])
        for row in by_category:
            writer.writerow([
                row.get("name"),
                row.get("count"),
                row.get("orders", 0),
                row.get("revenue", 0.0),
                row.get("total_value"),
                row.get("average_value"),
                row.get("percentage"),
            ])
        writer.writerow([])

    payment_stats = results.get("payment_stats", [])
    if payment_stats:
        writer.writerow(["Payment Success vs Failure Statistics"])
        writer.writerow(["Payment Status", "Count", "Value (INR)"])
        for row in payment_stats:
            writer.writerow([row.get("name"), row.get("count"), row.get("value", 0.0)])
        writer.writerow([])

    by_hour = results.get("by_hour", [])
    if by_hour:
        writer.writerow(["Hourly Order & Revenue Summary"])
        writer.writerow(["Time Interval", "Events", "Orders", "Sales Revenue (INR)"])
        for row in by_hour:
            writer.writerow([
                row.get("interval"),
                row.get("count"),
                row.get("orders", 0),
                row.get("revenue", 0.0),
            ])
        writer.writerow([])

    by_day = results.get("by_day", [])
    if by_day:
        writer.writerow(["Daily Order & Revenue Summary"])
        writer.writerow(["Date", "Events", "Orders", "Sales Revenue (INR)"])
        for row in by_day:
            writer.writerow([
                row.get("date"),
                row.get("count"),
                row.get("orders", 0),
                row.get("revenue", 0.0),
            ])

    return output.getvalue().encode("utf-8")


def generate_json_report(analysis: Dict[str, Any]) -> bytes:
    payload = {
        "report_title": "EventFlow Commerce Analytics Report",
        "analysis_id": analysis.get("analysis_id"),
        "dataset_id": analysis.get("dataset_id"),
        "dataset_name": analysis.get("dataset_name"),
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "analysis_created_at": analysis.get("created_at"),
        "filters": analysis.get("filters", {}),
        "results": analysis.get("results", {}),
    }
    return json.dumps(payload, indent=2).encode("utf-8")


def generate_pdf_report(analysis: Dict[str, Any]) -> bytes:
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=letter, rightMargin=40, leftMargin=40, topMargin=40, bottomMargin=40)
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "EventFlowTitle",
        parent=styles["Heading1"],
        fontSize=18,
        textColor=colors.HexColor("#0F172A"),
        spaceAfter=6,
    )
    subtitle_style = ParagraphStyle(
        "EventFlowSub",
        parent=styles["Normal"],
        fontSize=10,
        textColor=colors.HexColor("#475569"),
        spaceAfter=14,
    )
    section_style = ParagraphStyle(
        "EventFlowSection",
        parent=styles["Heading2"],
        fontSize=13,
        textColor=colors.HexColor("#1E3A8A"),
        spaceBefore=12,
        spaceAfter=6,
    )

    elements = []
    dataset_name = analysis.get("dataset_name", "Unknown Dataset")
    generated_at = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")

    elements.append(Paragraph("EventFlow Commerce Analytics — Sales & Event Report", title_style))
    elements.append(Paragraph(f"Dataset: <b>{dataset_name}</b> &nbsp;|&nbsp; Generated: {generated_at}", subtitle_style))

    results = analysis.get("results", {})
    summary = results.get("summary", {})
    summary_data = [
        ["E-Commerce Metric", "Value"],
        ["Total Orders", f"{summary.get('total_orders', 0):,}"],
        ["Total Sales Revenue", f"INR {summary.get('total_sales_revenue', 0):,.2f}"],
        ["Average Order Value", f"INR {summary.get('average_order_value', 0):,.2f}"],
        ["Successful Payments", f"{summary.get('successful_payments', 0):,}"],
        ["Failed Payments", f"{summary.get('failed_payments', 0):,} (INR {summary.get('failed_payment_value', 0):,.2f})"],
        ["Total Refunds", f"{summary.get('total_refunds', 0):,} (INR {summary.get('total_refund_value', 0):,.2f})"],
        ["Net Revenue", f"INR {summary.get('net_revenue', 0):,.2f}"],
        ["Products Viewed / Add to Cart", f"{summary.get('products_viewed', 0):,} / {summary.get('add_to_cart_events', 0):,}"],
    ]
    elements.append(Paragraph("E-Commerce Business Summary", section_style))
    t = Table(summary_data, colWidths=[240, 260])
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1E293B")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F8FAFC")]),
        ("PADDING", (0, 0), (-1, -1), 6),
    ]))
    elements.append(t)
    elements.append(Spacer(1, 10))

    by_category = results.get("by_category", [])
    if by_category:
        elements.append(Paragraph("Product Category Sales", section_style))
        cat_rows = [["Category", "Events", "Orders", "Sales Revenue (INR)", "Share (%)"]]
        for r in by_category:
            cat_rows.append([
                str(r.get("name", "")),
                str(r.get("count", 0)),
                str(r.get("orders", 0)),
                f"INR {r.get('revenue', 0):,.2f}",
                f"{r.get('percentage', 0)}%",
            ])
        ct = Table(cat_rows, colWidths=[140, 70, 70, 140, 80])
        ct.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1D4ED8")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F8FAFC")]),
            ("PADDING", (0, 0), (-1, -1), 5),
        ]))
        elements.append(ct)

    doc.build(elements)
    return buffer.getvalue()
