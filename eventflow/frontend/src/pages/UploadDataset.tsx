import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  UploadCloud,
  FileText,
  X,
  CheckCircle2,
  AlertTriangle,
  Download,
  Loader2,
  ArrowRight,
} from 'lucide-react';
import { Layout } from '@/components/Layout';
import { StatusBadge } from '@/components/StatusBadge';
import { useToast } from '@/context/ToastContext';
import { apiRequest, downloadFileWithAuth } from '@/services/api';
import { ValidationReport } from '@/types';
import { formatBytes } from '@/lib/utils';

export function UploadDataset() {
  const { addToast } = useToast();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [datasetName, setDatasetName] = useState('');
  const [dragging, setDragging] = useState(false);
  const [validating, setValidating] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [validation, setValidation] = useState<ValidationReport | null>(null);
  const [error, setError] = useState('');

  const handleFileSelect = async (file: File) => {
    setError('');
    setValidation(null);
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (!ext || !['csv', 'json'].includes(ext)) {
      setError('Invalid file type. Please select a .json or .csv e-commerce event dataset.');
      return;
    }

    setSelectedFile(file);
    if (!datasetName) {
      setDatasetName(file.name.replace(/\.(csv|json)$/i, ''));
    }

    setValidating(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await apiRequest<{ validation: ValidationReport }>('/datasets/validate', {
        method: 'POST',
        body: formData,
      });
      setValidation(res.validation);
      if (res.validation.valid_records > 0) {
        addToast(
          `Validated ${res.validation.valid_records} valid events (${res.validation.total_nulls} nulls detected).`,
          'success'
        );
      } else {
        addToast('No valid records detected in this file.', 'error');
      }
    } catch (err: any) {
      setError(err.message || 'Validation failed.');
    } finally {
      setValidating(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFileSelect(file);
  };

  const clearSelection = () => {
    setSelectedFile(null);
    setDatasetName('');
    setValidation(null);
    setError('');
    setProgress(0);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleUploadToS3 = async () => {
    if (!selectedFile) return;
    setUploading(true);
    setProgress(25);
    setError('');

    const timer = setInterval(() => {
      setProgress((p) => (p < 85 ? p + 15 : p));
    }, 250);

    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('dataset_name', datasetName.trim() || selectedFile.name);

      const res = await apiRequest<{
        message: string;
        dataset: { dataset_id: string };
      }>('/datasets/upload', {
        method: 'POST',
        body: formData,
      });

      clearInterval(timer);
      setProgress(100);
      addToast(res.message, 'success');
      setTimeout(() => {
        navigate(`/analysis?datasetId=${res.dataset.dataset_id}`);
      }, 600);
    } catch (err: any) {
      clearInterval(timer);
      setProgress(0);
      setError(err.message || 'Upload failed.');
      addToast(err.message || 'Upload failed.', 'error');
    } finally {
      setUploading(false);
    }
  };

  return (
    <Layout title="Upload Event Data">
      <div className="space-y-6 max-w-5xl mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-[#0F172A]">E-Commerce Dataset Upload &amp; Validation</h2>
            <p className="text-sm text-[#64748B] mt-1">
              Upload JSON or CSV shopping event logs. Columns are mapped by name regardless of order.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => downloadFileWithAuth('/datasets/sample?type=ecommerce', 'eventflow_ecommerce_events.json')}
              className="ef-btn-secondary"
            >
              <Download className="w-4 h-4" />
              E-Commerce Sample (117 events)
            </button>
            <button
              onClick={() => downloadFileWithAuth('/datasets/sample?type=null_test', 'eventflow_null_test_events.json')}
              className="ef-btn-secondary"
            >
              <Download className="w-4 h-4" />
              Null-Test Dataset
            </button>
          </div>
        </div>

        {/* Upload Card */}
        <div className="ef-card p-6 space-y-5">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-xl p-10 text-center cursor-pointer transition-colors ${
              dragging
                ? 'border-[#3B82F6] bg-[#3B82F6]/10'
                : 'border-[#CBD5E1] hover:border-[#3B82F6]/60 bg-[#F8FAFC]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFileSelect(file);
              }}
            />
            <div className="w-12 h-12 rounded-xl bg-[#3B82F6]/15 text-[#2563EB] flex items-center justify-center mx-auto mb-3">
              <UploadCloud className="w-6 h-6" />
            </div>
            <p className="text-sm font-medium text-[#0F172A]">
              Drag and drop your e-commerce JSON or CSV dataset, or <span className="text-[#2563EB]">browse files</span>
            </p>
            <p className="text-xs text-[#64748B] mt-1.5">
              Required: event_id, timestamp, event_type, status, value • Optional: category, currency, product_id, product_name, order_id, session_id, quantity
            </p>
          </div>

          {error && (
            <div className="p-3.5 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/30 text-sm text-[#DC2626] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}

          {selectedFile && (
            <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-lg bg-[#3B82F6]/15 text-[#2563EB] flex items-center justify-center shrink-0">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#0F172A] truncate">{selectedFile.name}</p>
                    <p className="text-xs text-[#64748B]">
                      {formatBytes(selectedFile.size)} • {selectedFile.name.split('.').pop()?.toUpperCase()}
                    </p>
                  </div>
                </div>
                <button
                  onClick={clearSelection}
                  className="inline-flex items-center gap-1.5 text-xs text-[#64748B] hover:text-[#DC2626] px-2.5 py-1.5 rounded-lg hover:bg-[#F1F5F9]"
                >
                  <X className="w-4 h-4" />
                  Remove file
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#64748B]">Dataset Name</label>
                  <input
                    type="text"
                    value={datasetName}
                    onChange={(e) => setDatasetName(e.target.value)}
                    placeholder="e.g. Storefront Events Dec 2026"
                    className="ef-input"
                  />
                </div>
                <button
                  onClick={handleUploadToS3}
                  disabled={validating || uploading || !validation || validation.valid_records === 0}
                  className="ef-btn-primary w-full sm:w-auto"
                >
                  {uploading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Uploading to S3...
                    </>
                  ) : (
                    <>
                      Upload &amp; Process Dataset
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>

              {(uploading || progress > 0) && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs text-[#64748B]">
                    <span>Storing in S3, validating nulls &amp; aggregating metrics</span>
                    <span>{progress}%</span>
                  </div>
                  <div className="w-full h-2 bg-[#F1F5F9] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#3B82F6] transition-all duration-300"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Validation Summary & Null Audit */}
        {validating && (
          <div className="ef-card p-8 flex items-center justify-center gap-3 text-sm text-[#64748B]">
            <Loader2 className="w-5 h-5 animate-spin text-[#2563EB]" />
            Mapping columns, auditing null values, and validating records...
          </div>
        )}

        {validation && !validating && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
              <div className="ef-card p-4">
                <p className="text-xs text-[#64748B]">Total Records</p>
                <p className="text-xl font-bold text-[#0F172A] mt-1">{validation.total_records}</p>
              </div>
              <div className="ef-card p-4">
                <p className="text-xs text-[#64748B]">Valid Records</p>
                <p className="text-xl font-bold text-[#16A34A] mt-1">{validation.valid_records}</p>
              </div>
              <div className="ef-card p-4">
                <p className="text-xs text-[#64748B]">Invalid Excluded</p>
                <p className="text-xl font-bold text-[#DC2626] mt-1">{validation.invalid_records}</p>
              </div>
              <div className="ef-card p-4">
                <p className="text-xs text-[#64748B]">Existing Nulls</p>
                <p className="text-xl font-bold text-[#D97706] mt-1">{validation.existing_nulls}</p>
              </div>
              <div className="ef-card p-4">
                <p className="text-xs text-[#64748B]">Added Nulls</p>
                <p className="text-xl font-bold text-[#8B5CF6] mt-1">{validation.added_nulls}</p>
              </div>
              <div className="ef-card p-4">
                <p className="text-xs text-[#64748B]">Total Nulls</p>
                <p className="text-xl font-bold text-[#2563EB] mt-1">{validation.total_nulls}</p>
              </div>
              <div className="ef-card p-4">
                <p className="text-xs text-[#64748B]">Status</p>
                <div className="mt-1.5">
                  <StatusBadge status={validation.validation_status} />
                </div>
              </div>
            </div>

            {validation.errors_sample.length > 0 && (
              <div className="ef-card p-5 space-y-2 border-[#F59E0B]/40">
                <h3 className="text-sm font-semibold text-[#D97706] flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4" />
                  Invalid Records Excluded from Business Metrics ({validation.invalid_records} rows)
                </h3>
                <ul className="text-xs text-[#64748B] space-y-1 list-disc list-inside">
                  {validation.errors_sample.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="ef-card overflow-hidden">
              <div className="p-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#0F172A]">Dataset Preview (First 10 rows)</h3>
                <span className="text-xs text-[#64748B] flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A]" />
                  Nulls by field:{' '}
                  {Object.entries(validation.nulls_by_field || {})
                    .filter(([, v]) => v > 0)
                    .map(([k, v]) => `${k}: ${v}`)
                    .join(' • ') || 'None'}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#F8FAFC] text-xs uppercase text-[#64748B] border-b border-[#E2E8F0]">
                    <tr>
                      <th className="px-4 py-3">Event ID</th>
                      <th className="px-4 py-3">Event Type</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Timestamp</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Value</th>
                      <th className="px-4 py-3">Currency</th>
                      <th className="px-4 py-3">Order ID</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {validation.preview.map((row, idx) => (
                      <tr
                        key={idx}
                        className={row._valid === false ? 'bg-[#EF4444]/10 text-[#DC2626]' : 'hover:bg-[#F8FAFC]'}
                      >
                        <td className="px-4 py-2.5 font-mono text-xs">{row.event_id}</td>
                        <td className="px-4 py-2.5">{row.event_type}</td>
                        <td className="px-4 py-2.5 text-xs">{row.category || 'null'}</td>
                        <td className="px-4 py-2.5 font-mono text-xs">{row.timestamp}</td>
                        <td className="px-4 py-2.5">
                          <StatusBadge status={row.status} />
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono">{row.value}</td>
                        <td className="px-4 py-2.5 font-mono text-xs">{row.currency || 'INR'}</td>
                        <td className="px-4 py-2.5 font-mono text-xs">{row.order_id || 'null'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
