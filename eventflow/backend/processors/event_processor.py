import io
import json
from typing import Any, Dict, List, Optional, Tuple
import numpy as np
import pandas as pd

REQUIRED_COLUMNS = ["event_id", "event_type", "timestamp", "status", "value"]
OPTIONAL_COLUMNS = [
    "category",
    "currency",
    "product_id",
    "product_name",
    "order_id",
    "session_id",
    "quantity",
]
ALL_SUPPORTED_COLUMNS = REQUIRED_COLUMNS + OPTIONAL_COLUMNS

COLUMN_ALIASES = {
    "event_id": ["event_id", "eventid", "id", "event id"],
    "event_type": ["event_type", "eventtype", "type", "event type", "action"],
    "timestamp": ["timestamp", "time", "created_at", "date", "event_time", "occurred_at"],
    "status": ["status", "state", "event_status", "result", "order_status"],
    "value": ["value", "amount", "price", "total", "revenue", "event_value"],
    "category": ["category", "product_category", "event_category", "dept"],
    "currency": ["currency", "curr", "currency_code"],
    "product_id": ["product_id", "productid", "sku", "item_id"],
    "product_name": ["product_name", "productname", "item_name", "title"],
    "order_id": ["order_id", "orderid", "order_number"],
    "session_id": ["session_id", "sessionid", "visit_id"],
    "quantity": ["quantity", "qty", "units"],
}

ECOMMERCE_EVENT_TYPES = [
    "product_view",
    "add_to_cart",
    "remove_from_cart",
    "checkout",
    "purchase",
    "payment",
    "refund",
    "order_shipped",
    "order_delivered",
]


def _normalize_columns(df: pd.DataFrame) -> pd.DataFrame:
    """Map columns by their names regardless of order."""
    col_map = {}
    lower_cols = {str(c).strip().lower(): c for c in df.columns}
    for target_col, aliases in COLUMN_ALIASES.items():
        for alias in aliases:
            if alias in lower_cols:
                orig = lower_cols[alias]
                if orig not in col_map:
                    col_map[orig] = target_col
                break
    return df.rename(columns=col_map)


def read_dataset_bytes(file_bytes: bytes, file_type: str) -> pd.DataFrame:
    """Read CSV or JSON bytes into a Pandas DataFrame safely."""
    ft = file_type.lower().strip().lstrip(".")
    if ft == "csv":
        return pd.read_csv(io.BytesIO(file_bytes))
    elif ft == "json":
        text = file_bytes.decode("utf-8-sig")
        data = json.loads(text)
        if isinstance(data, dict):
            for key in ("events", "data", "records", "items"):
                if key in data and isinstance(data[key], list):
                    data = data[key]
                    break
            else:
                data = [data]
        if not isinstance(data, list):
            raise ValueError("JSON dataset must be an array of event objects.")
        return pd.DataFrame(data)
    else:
        raise ValueError(f"Unsupported file type: {file_type}. Only CSV and JSON are supported.")


def _is_null_series(s: pd.Series) -> pd.Series:
    return (
        s.isna()
        | (s.astype(str).str.strip() == "")
        | (s.astype(str).str.strip().str.lower().isin(["nan", "none", "null"]))
    )


def validate_dataset(file_bytes: bytes, file_type: str) -> Tuple[Dict[str, Any], pd.DataFrame]:
    """
    Validate raw CSV or JSON e-commerce dataset bytes.
    - Maps columns by name regardless of order.
    - Detects existing null values and fills missing optional columns with null (added_nulls).
    - Separates valid records from invalid records with clear explanations.
    """
    df = read_dataset_bytes(file_bytes, file_type)
    df = _normalize_columns(df)

    total_records = int(len(df))
    missing_required = [c for c in REQUIRED_COLUMNS if c not in df.columns]

    if total_records == 0:
        return {
            "total_records": 0,
            "valid_records": 0,
            "invalid_records": 0,
            "missing_columns": missing_required,
            "missing_fields": {c: 0 for c in REQUIRED_COLUMNS},
            "existing_nulls": 0,
            "added_nulls": 0,
            "total_nulls": 0,
            "nulls_by_field": {},
            "validation_status": "Invalid",
            "errors_sample": ["Dataset contains no records."],
            "invalid_rows": [],
            "preview": [],
        }, pd.DataFrame(columns=ALL_SUPPORTED_COLUMNS)

    if missing_required:
        preview_df = df.head(10).fillna("").astype(str)
        return {
            "total_records": total_records,
            "valid_records": 0,
            "invalid_records": total_records,
            "missing_columns": missing_required,
            "missing_fields": {c: (total_records if c in missing_required else 0) for c in REQUIRED_COLUMNS},
            "existing_nulls": 0,
            "added_nulls": 0,
            "total_nulls": 0,
            "nulls_by_field": {},
            "validation_status": "Invalid",
            "errors_sample": [f"Missing required columns: {', '.join(missing_required)}"],
            "invalid_rows": [],
            "preview": preview_df.to_dict(orient="records"),
        }, pd.DataFrame(columns=ALL_SUPPORTED_COLUMNS)

    # Count existing nulls across present supported columns BEFORE filling missing optional columns
    present_supported = [c for c in ALL_SUPPORTED_COLUMNS if c in df.columns]
    existing_nulls = 0
    nulls_by_field: Dict[str, int] = {}
    for col in present_supported:
        cnt = int(_is_null_series(df[col]).sum())
        existing_nulls += cnt
        nulls_by_field[col] = cnt

    # Fill missing optional columns with None (null) and count added nulls
    work = df.copy()
    added_nulls = 0
    for col in OPTIONAL_COLUMNS:
        if col not in work.columns:
            work[col] = None
            added_nulls += total_records
            nulls_by_field[col] = total_records

    total_nulls = existing_nulls + added_nulls
    missing_fields = {c: nulls_by_field.get(c, 0) for c in REQUIRED_COLUMNS}

    # Validate required fields
    parsed_ts = pd.to_datetime(work["timestamp"], errors="coerce")
    parsed_val = pd.to_numeric(work["value"], errors="coerce")

    valid_event_id = ~_is_null_series(work["event_id"])
    valid_event_type = ~_is_null_series(work["event_type"])
    valid_status = ~_is_null_series(work["status"])
    valid_ts = parsed_ts.notna()
    valid_val = parsed_val.notna() & np.isfinite(parsed_val) & (parsed_val >= 0)

    valid_mask = valid_event_id & valid_event_type & valid_status & valid_ts & valid_val

    errors_sample: List[str] = []
    invalid_rows: List[Dict[str, Any]] = []
    invalid_indices = work.index[~valid_mask].tolist()
    for idx in invalid_indices[:25]:
        reasons = []
        if not valid_event_id.loc[idx]:
            reasons.append("missing event_id")
        if not valid_event_type.loc[idx]:
            reasons.append("missing event_type")
        if not valid_status.loc[idx]:
            reasons.append("missing status")
        if not valid_ts.loc[idx]:
            reasons.append("invalid or unparseable timestamp")
        if not valid_val.loc[idx]:
            reasons.append("non-numeric or negative value")
        reason_str = ", ".join(reasons)
        errors_sample.append(f"Row {idx + 1}: {reason_str}")
        invalid_rows.append({
            "row": int(idx + 1),
            "event_id": "" if pd.isna(work.loc[idx, "event_id"]) else str(work.loc[idx, "event_id"]),
            "event_type": "" if pd.isna(work.loc[idx, "event_type"]) else str(work.loc[idx, "event_type"]),
            "reason": reason_str,
        })

    valid_records = int(valid_mask.sum())
    invalid_records = total_records - valid_records

    if valid_records == 0:
        validation_status = "Invalid"
    elif invalid_records > 0:
        validation_status = "Partial"
    else:
        validation_status = "Valid"

    clean_df = work.loc[valid_mask, ALL_SUPPORTED_COLUMNS].copy()
    clean_df["event_type"] = clean_df["event_type"].astype(str).str.strip().str.lower()
    clean_df["status"] = clean_df["status"].astype(str).str.strip()
    clean_df["timestamp_dt"] = parsed_ts.loc[valid_mask]
    clean_df["timestamp"] = clean_df["timestamp_dt"].dt.strftime("%Y-%m-%dT%H:%M:%S")
    clean_df["value"] = parsed_val.loc[valid_mask].astype(float)

    # Normalize optional text fields cleanly (keeping None for missing/null)
    clean_df["currency"] = clean_df["currency"].apply(
        lambda v: "INR" if (pd.isna(v) or str(v).strip().lower() in ("", "nan", "none", "null")) else str(v).strip().upper()
    )
    clean_df["category"] = clean_df["category"].apply(
        lambda v: None if (pd.isna(v) or str(v).strip().lower() in ("", "nan", "none", "null")) else str(v).strip()
    )
    for opt_col in ("product_id", "product_name", "order_id", "session_id"):
        clean_df[opt_col] = clean_df[opt_col].apply(
            lambda v: None if (pd.isna(v) or str(v).strip().lower() in ("", "nan", "none", "null")) else str(v).strip()
        )
    clean_df["quantity"] = pd.to_numeric(clean_df["quantity"], errors="coerce")

    preview_rows = []
    for idx, row in work.head(10).iterrows():
        preview_rows.append({
            "event_id": "null" if _is_null_series(pd.Series([row.get("event_id")])).iloc[0] else str(row.get("event_id")),
            "event_type": "null" if _is_null_series(pd.Series([row.get("event_type")])).iloc[0] else str(row.get("event_type")),
            "category": "null" if _is_null_series(pd.Series([row.get("category")])).iloc[0] else str(row.get("category")),
            "timestamp": "null" if _is_null_series(pd.Series([row.get("timestamp")])).iloc[0] else str(row.get("timestamp")),
            "status": "null" if _is_null_series(pd.Series([row.get("status")])).iloc[0] else str(row.get("status")),
            "value": "null" if _is_null_series(pd.Series([row.get("value")])).iloc[0] else str(row.get("value")),
            "currency": "INR" if _is_null_series(pd.Series([row.get("currency")])).iloc[0] else str(row.get("currency")),
            "order_id": "null" if _is_null_series(pd.Series([row.get("order_id")])).iloc[0] else str(row.get("order_id")),
            "_valid": bool(valid_mask.loc[idx]),
        })

    report = {
        "total_records": total_records,
        "valid_records": valid_records,
        "invalid_records": invalid_records,
        "missing_columns": [],
        "missing_fields": missing_fields,
        "existing_nulls": existing_nulls,
        "added_nulls": added_nulls,
        "total_nulls": total_nulls,
        "nulls_by_field": nulls_by_field,
        "validation_status": validation_status,
        "errors_sample": errors_sample,
        "invalid_rows": invalid_rows,
        "preview": preview_rows,
    }
    return report, clean_df


def _calc_group_stats(grouped_df: pd.DataFrame) -> Dict[str, Any]:
    count = int(len(grouped_df))
    if count == 0:
        return {
            "count": 0,
            "total_value": 0.0,
            "average_value": 0.0,
            "min_value": 0.0,
            "max_value": 0.0,
            "orders": 0,
            "revenue": 0.0,
        }
    total_val = float(grouped_df["value"].sum())
    avg_val = total_val / count

    # E-commerce revenue & orders strictly from successful INR purchases (avoid double counting payments)
    succ_purchases = grouped_df[
        (grouped_df["event_type"].str.lower() == "purchase")
        & (grouped_df["status"].str.lower() == "success")
    ]
    inr_purchases = succ_purchases[succ_purchases["currency"].str.upper() == "INR"]
    if "order_id" in succ_purchases.columns and succ_purchases["order_id"].notna().any():
        orders = int(succ_purchases["order_id"].dropna().nunique())
    else:
        orders = int(len(succ_purchases))
    revenue = float(inr_purchases["value"].sum())

    return {
        "count": count,
        "total_value": round(total_val, 2),
        "average_value": round(avg_val, 2),
        "min_value": round(float(grouped_df["value"].min()), 2),
        "max_value": round(float(grouped_df["value"].max()), 2),
        "orders": orders,
        "revenue": round(revenue, 2),
    }


def analyze_dataset(
    clean_df: pd.DataFrame,
    category: Optional[str] = None,
    event_type: Optional[str] = None,
    status: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    group_by: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """
    Filter and group valid e-commerce event records, computing:
    - Distinct purchased orders, Sales Revenue (INR), Average Order Value (INR)
    - Successful & Failed Payments, Refunds & Net Revenue (INR)
    - Product Views, Add to Cart, Shopping Funnel
    - Category, Event Type, Status, Order Status, Hourly & Daily groupings
    """
    if group_by is None or len(group_by) == 0:
        group_by = ["category", "event_type", "status", "hour", "day"]

    df = clean_df.copy()
    if len(df) > 0:
        if "timestamp_dt" not in df.columns:
            df["timestamp_dt"] = pd.to_datetime(df["timestamp"], errors="coerce")
            df = df.dropna(subset=["timestamp_dt"])
        df["value"] = pd.to_numeric(df["value"], errors="coerce")
        df = df.dropna(subset=["value"])
        df["event_type"] = df["event_type"].astype(str).str.strip().str.lower()
        df["status"] = df["status"].astype(str).str.strip()
        if "currency" not in df.columns:
            df["currency"] = "INR"
        else:
            df["currency"] = df["currency"].fillna("INR").astype(str).str.strip().str.upper()
        if "category" not in df.columns:
            df["category"] = df["event_type"]
        df["group_category"] = df["category"].fillna("Uncategorized").astype(str)

    # Available filter options before filtering
    avail_categories = sorted(df["group_category"].unique().tolist()) if len(df) > 0 else []
    avail_event_types = sorted(df["event_type"].unique().tolist()) if len(df) > 0 else []
    avail_statuses = sorted(df["status"].unique().tolist()) if len(df) > 0 else []

    # Apply filters
    if category and category.lower() != "all":
        df = df[df["group_category"].str.lower() == category.strip().lower()]

    if event_type and event_type.lower() != "all":
        df = df[df["event_type"].str.lower() == event_type.strip().lower()]

    if status and status.lower() != "all":
        df = df[df["status"].str.lower() == status.strip().lower()]

    if start_date and len(df) > 0:
        start_dt = pd.to_datetime(start_date, errors="coerce")
        if pd.notna(start_dt):
            df = df[df["timestamp_dt"] >= start_dt]

    if end_date and len(df) > 0:
        end_dt = pd.to_datetime(end_date, errors="coerce")
        if pd.notna(end_dt):
            if len(end_date.strip()) <= 10:
                end_dt = end_dt + pd.Timedelta(days=1) - pd.Timedelta(seconds=1)
            df = df[df["timestamp_dt"] <= end_dt]

    total_count = int(len(df))
    if total_count == 0:
        return {
            "summary": {
                "total_count": 0,
                "total_value": 0.0,
                "average_value": 0.0,
                "min_value": 0.0,
                "max_value": 0.0,
                "total_orders": 0,
                "total_sales_revenue": 0.0,
                "average_order_value": 0.0,
                "successful_payments": 0,
                "failed_payments": 0,
                "failed_payment_value": 0.0,
                "total_refunds": 0,
                "total_refund_value": 0.0,
                "net_revenue": 0.0,
                "products_viewed": 0,
                "add_to_cart_events": 0,
                "checkout_events": 0,
                "non_inr_currencies": {},
            },
            "funnel": [
                {"stage": "Product View", "count": 0},
                {"stage": "Add to Cart", "count": 0},
                {"stage": "Checkout", "count": 0},
                {"stage": "Purchase", "count": 0},
            ],
            "payment_stats": [
                {"name": "Success", "count": 0, "value": 0.0},
                {"name": "Failed", "count": 0, "value": 0.0},
            ],
            "order_status_distribution": [],
            "by_category": [],
            "by_event_type": [],
            "by_status": [],
            "by_hour": [],
            "by_day": [],
            "combined_groups": [],
            "available_categories": avail_categories,
            "available_event_types": avail_event_types,
            "available_statuses": avail_statuses,
        }

    # Business Calculations (INR only for INR metrics; never silently convert other currencies)
    succ_purchases = df[(df["event_type"] == "purchase") & (df["status"].str.lower() == "success")]
    if "order_id" in succ_purchases.columns and succ_purchases["order_id"].notna().any():
        total_orders = int(succ_purchases["order_id"].dropna().nunique())
    else:
        total_orders = int(len(succ_purchases))

    inr_purchases = succ_purchases[succ_purchases["currency"] == "INR"]
    total_sales_revenue = round(float(inr_purchases["value"].sum()), 2)
    average_order_value = round(total_sales_revenue / total_orders, 2) if total_orders > 0 else 0.0

    # Non-INR purchases reported separately without silent conversion
    non_inr_df = succ_purchases[succ_purchases["currency"] != "INR"]
    non_inr_currencies = {
        str(curr): round(float(grp["value"].sum()), 2)
        for curr, grp in non_inr_df.groupby("currency")
    }

    payments_df = df[df["event_type"] == "payment"]
    succ_payments_df = payments_df[payments_df["status"].str.lower() == "success"]
    failed_payments_df = payments_df[payments_df["status"].str.lower() == "failed"]
    successful_payments = int(len(succ_payments_df))
    failed_payments = int(len(failed_payments_df))
    failed_payment_value = round(
        float(failed_payments_df[failed_payments_df["currency"] == "INR"]["value"].sum()), 2
    )
    succ_payment_value = round(
        float(succ_payments_df[succ_payments_df["currency"] == "INR"]["value"].sum()), 2
    )

    refunds_df = df[df["event_type"] == "refund"]
    total_refunds = int(len(refunds_df))
    total_refund_value = round(
        float(refunds_df[refunds_df["currency"] == "INR"]["value"].sum()), 2
    )
    net_revenue = round(total_sales_revenue - total_refund_value, 2)

    products_viewed = int((df["event_type"] == "product_view").sum())
    add_to_cart_events = int((df["event_type"] == "add_to_cart").sum())
    checkout_events = int((df["event_type"] == "checkout").sum())

    total_value = float(df["value"].sum())
    summary = {
        "total_count": total_count,
        "total_value": round(total_value, 2),
        "average_value": round(total_value / total_count, 2),
        "min_value": round(float(df["value"].min()), 2),
        "max_value": round(float(df["value"].max()), 2),
        "total_orders": total_orders,
        "total_sales_revenue": total_sales_revenue,
        "average_order_value": average_order_value,
        "successful_payments": successful_payments,
        "failed_payments": failed_payments,
        "failed_payment_value": failed_payment_value,
        "total_refunds": total_refunds,
        "total_refund_value": total_refund_value,
        "net_revenue": net_revenue,
        "products_viewed": products_viewed,
        "add_to_cart_events": add_to_cart_events,
        "checkout_events": checkout_events,
        "non_inr_currencies": non_inr_currencies,
    }

    funnel = [
        {"stage": "Product View", "count": products_viewed},
        {"stage": "Add to Cart", "count": add_to_cart_events},
        {"stage": "Checkout", "count": checkout_events},
        {"stage": "Purchase", "count": int(len(succ_purchases))},
    ]

    payment_stats = [
        {"name": "Success", "count": successful_payments, "value": succ_payment_value},
        {"name": "Failed", "count": failed_payments, "value": failed_payment_value},
    ]

    # Order status distribution across order lifecycle events
    order_lifecycle = df[
        df["event_type"].isin(["checkout", "purchase", "order_shipped", "order_delivered", "refund"])
    ]
    order_status_distribution = []
    if len(order_lifecycle) > 0:
        counts_map = {
            "Purchased": int(len(succ_purchases)),
            "Shipped": int((df["event_type"] == "order_shipped").sum()),
            "Delivered": int((df["event_type"] == "order_delivered").sum()),
            "Refunded": total_refunds,
            "Checkout Pending": int((df["event_type"] == "checkout").sum()),
        }
        order_status_distribution = [
            {"name": k, "count": v} for k, v in counts_map.items() if v > 0
        ]

    by_category = []
    if "category" in group_by:
        for cat_name, grp in df.groupby("group_category", sort=True):
            stats = _calc_group_stats(grp)
            stats["name"] = str(cat_name)
            stats["percentage"] = round((stats["count"] / total_count) * 100, 1)
            by_category.append(stats)
        by_category.sort(key=lambda x: (x["revenue"], x["count"]), reverse=True)

    by_event_type = []
    for et_name, grp in df.groupby("event_type", sort=True):
        stats = _calc_group_stats(grp)
        stats["name"] = str(et_name)
        stats["percentage"] = round((stats["count"] / total_count) * 100, 1)
        by_event_type.append(stats)
    by_event_type.sort(key=lambda x: x["count"], reverse=True)

    by_status = []
    if "status" in group_by:
        for st_name, grp in df.groupby("status", sort=True):
            stats = _calc_group_stats(grp)
            stats["name"] = str(st_name)
            stats["percentage"] = round((stats["count"] / total_count) * 100, 1)
            by_status.append(stats)
        by_status.sort(key=lambda x: x["count"], reverse=True)

    by_hour = []
    if "hour" in group_by:
        df["hour_num"] = df["timestamp_dt"].dt.hour
        for hr, grp in df.groupby("hour_num", sort=True):
            hr_int = int(hr)
            next_hr = (hr_int + 1) % 24
            stats = _calc_group_stats(grp)
            stats["hour"] = hr_int
            stats["interval"] = f"{hr_int:02d}:00 - {next_hr:02d}:00"
            by_hour.append(stats)

    by_day = []
    if "day" in group_by:
        df["day_str"] = df["timestamp_dt"].dt.strftime("%Y-%m-%d")
        for day_str, grp in df.groupby("day_str", sort=True):
            stats = _calc_group_stats(grp)
            stats["date"] = str(day_str)
            by_day.append(stats)

    combined_groups = []
    group_cols = []
    if "category" in group_by:
        group_cols.append(("category", "group_category"))
    if "event_type" in group_by:
        group_cols.append(("event_type", "event_type"))
    if "status" in group_by:
        group_cols.append(("status", "status"))
    if "day" in group_by:
        if "day_str" not in df.columns:
            df["day_str"] = df["timestamp_dt"].dt.strftime("%Y-%m-%d")
        group_cols.append(("day", "day_str"))
    if "hour" in group_by:
        if "hour_num" not in df.columns:
            df["hour_num"] = df["timestamp_dt"].dt.hour
        df["hour_interval"] = df["hour_num"].apply(lambda h: f"{int(h):02d}:00 - {(int(h)+1)%24:02d}:00")
        group_cols.append(("hour", "hour_interval"))

    if len(group_cols) > 1:
        col_names = [c[1] for c in group_cols]
        labels = [c[0] for c in group_cols]
        for keys, grp in df.groupby(col_names, sort=True):
            if not isinstance(keys, tuple):
                keys = (keys,)
            stats = _calc_group_stats(grp)
            for lbl, val in zip(labels, keys):
                stats[lbl] = str(val)
            combined_groups.append(stats)
        combined_groups.sort(key=lambda x: x["count"], reverse=True)

    return {
        "summary": summary,
        "funnel": funnel,
        "payment_stats": payment_stats,
        "order_status_distribution": order_status_distribution,
        "by_category": by_category,
        "by_event_type": by_event_type,
        "by_status": by_status,
        "by_hour": by_hour,
        "by_day": by_day,
        "combined_groups": combined_groups[:100],
        "available_categories": avail_categories,
        "available_event_types": avail_event_types,
        "available_statuses": avail_statuses,
    }
