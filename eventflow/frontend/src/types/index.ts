export interface UserPreferences {
  theme: 'dark' | 'light';
  date_format: string;
  time_format: '24h' | '12h';
  default_grouping: string;
}

export interface User {
  user_id: string;
  full_name: string;
  email: string;
  role: string;
  is_admin?: boolean;
  organization: string;
  has_password?: boolean;
  preferences: UserPreferences;
  created_at?: string;
}

export interface ValidationPreviewRow {
  event_id: string;
  event_type: string;
  category?: string;
  timestamp: string;
  status: string;
  value: string;
  currency?: string;
  order_id?: string;
  _valid?: boolean;
}

export interface ValidationReport {
  total_records: number;
  valid_records: number;
  invalid_records: number;
  missing_columns: string[];
  missing_fields: Record<string, number>;
  existing_nulls: number;
  added_nulls: number;
  total_nulls: number;
  nulls_by_field: Record<string, number>;
  validation_status: 'Valid' | 'Partial' | 'Invalid';
  errors_sample: string[];
  invalid_rows: Array<{ row: number; event_id: string; event_type: string; reason: string }>;
  preview: ValidationPreviewRow[];
}

export interface Dataset {
  dataset_id: string;
  user_id: string;
  dataset_name: string;
  file_name: string;
  file_type: 'CSV' | 'JSON';
  file_size: number;
  s3_key: string;
  s3_uri: string;
  storage_mode: 's3' | 'local';
  total_records: number;
  valid_records: number;
  invalid_records: number;
  existing_nulls?: number;
  added_nulls?: number;
  total_nulls?: number;
  missing_fields: Record<string, number>;
  validation_status: string;
  processing_status: string;
  uploaded_at: string;
}

export interface GroupStat {
  name?: string;
  interval?: string;
  hour?: number;
  date?: string;
  category?: string;
  event_type?: string;
  status?: string;
  day?: string;
  count: number;
  orders?: number;
  revenue?: number;
  total_value: number;
  average_value: number;
  min_value: number;
  max_value: number;
  percentage?: number;
}

export interface AnalysisSummary {
  total_count: number;
  total_value: number;
  average_value: number;
  min_value: number;
  max_value: number;
  total_orders: number;
  total_sales_revenue: number;
  average_order_value: number;
  successful_payments: number;
  failed_payments: number;
  failed_payment_value: number;
  total_refunds: number;
  total_refund_value: number;
  net_revenue: number;
  products_viewed: number;
  add_to_cart_events: number;
  checkout_events: number;
  non_inr_currencies?: Record<string, number>;
}

export interface AnalysisResults {
  summary: AnalysisSummary;
  funnel: Array<{ stage: string; count: number }>;
  payment_stats: Array<{ name: string; count: number; value: number }>;
  order_status_distribution: Array<{ name: string; count: number }>;
  by_category: GroupStat[];
  by_event_type: GroupStat[];
  by_status: GroupStat[];
  by_hour: GroupStat[];
  by_day: GroupStat[];
  combined_groups: GroupStat[];
  available_categories: string[];
  available_event_types: string[];
  available_statuses: string[];
}

export interface AnalysisRecord {
  analysis_id: string;
  dataset_id: string;
  dataset_name: string;
  user_id: string;
  filters: {
    category: string;
    event_type?: string;
    status: string;
    start_date: string | null;
    end_date: string | null;
    group_by: string[];
  };
  results: AnalysisResults;
  created_at: string;
}

export interface AWSServiceStatus {
  mode: 'aws' | 'local';
  mode_label: string;
  region: string;
  checked_at: string;
  ec2: {
    service: string;
    status: string;
    instance_id: string;
    instance_state: string;
    instance_type: string;
    backend_status: string;
    message: string;
  };
  s3: {
    service: string;
    status: string;
    bucket_name: string;
    storage_status: string;
    file_count: number;
    files: Array<{ key: string; size: number; last_modified: string }>;
    message: string;
  };
  lambda?: {
    service: string;
    status: string;
    function_name: string;
    runtime: string;
    execution_status: string;
    message: string;
  };
  dynamodb: {
    service: string;
    status: string;
    table_name: string;
    datasets_table: string;
    connection_status: string;
    stored_records: number;
    analyses_count?: number;
    datasets_count?: number;
    message: string;
  };
  iam: {
    service: string;
    status: string;
    role_name: string;
    permission_status: string;
    access_configuration: string;
    message: string;
  };
  cloudwatch?: {
    service: string;
    status: string;
    log_group: string;
    logging_status: string;
    message: string;
  };
}
