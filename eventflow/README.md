# EventFlow – Smart Event Grouping & Analysis Pipeline

EventFlow is a full-stack enterprise SaaS analytics application for uploading, validating, grouping, processing, and summarizing event datasets using Python, Pandas, React, and AWS (EC2, S3, DynamoDB, IAM).

## Architecture

- **Frontend:** React 18, Vite, TypeScript, Tailwind CSS, Lucide Icons, Recharts
- **Backend:** Python, Flask, Flask-CORS, Boto3, Pandas, NumPy, PyJWT, Werkzeug, ReportLab
- **AWS Services:**
  - **Amazon EC2:** Hosts the Flask API and Python/Pandas data-processing pipeline
  - **Amazon S3:** Stores uploaded CSV and JSON event datasets
  - **Amazon DynamoDB:** Stores dataset metadata, user profiles, and aggregated analysis results
  - **AWS IAM:** Least-privilege EC2 instance profile permissions (no hardcoded credentials)
- **Local Development Mode:** When AWS credentials or IAM roles are unavailable, EventFlow automatically uses a local S3 mirror (`backend/local_storage/s3/`) and local JSON tables (`backend/local_storage/db/`) and clearly reports the local status in the UI.

## Running Locally

### 1. Backend (Flask)

```bash
cd eventflow/backend
# Create & activate virtual environment (if not already created)
py -m venv venv
venv\Scripts\activate      # Windows
# source venv/bin/activate # macOS/Linux

pip install -r requirements.txt
python app.py
```

The backend runs on `http://127.0.0.1:5000`.

### 2. Frontend (React + Vite)

```bash
cd eventflow/frontend
npm install
npm run dev
```

The frontend runs on `http://localhost:5173` and proxies `/api/*` requests to `http://127.0.0.1:5000`.

### 3. Sample Dataset

A 120-record sample dataset is located at `eventflow/sample_data/events.json` and can also be downloaded directly from the **Upload Dataset** page.

## AWS Production Deployment Notes

1. Copy `.env.example` to `.env` and set `STORAGE_MODE=aws`, `AWS_REGION`, `AWS_S3_BUCKET`, and DynamoDB table names (`EventFlow_Datasets`, `EventFlow_Analyses`, `EventFlow_Users`).
2. Attach an IAM Role to your EC2 instance with `s3:PutObject`, `s3:GetObject`, `s3:ListBucket`, `s3:DeleteObject`, `s3:HeadBucket` on your S3 bucket and `dynamodb:PutItem`, `dynamodb:GetItem`, `dynamodb:Scan`, `dynamodb:Query`, `dynamodb:DeleteItem`, `dynamodb:DescribeTable` on your DynamoDB tables.
3. Build the frontend (`npm run build`) and serve `dist/` behind Nginx or Flask, with Gunicorn running `app:app`.
