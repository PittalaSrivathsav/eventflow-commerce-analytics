import React, { useEffect, useState } from 'react';
import { Server, HardDrive, Database, ShieldCheck, Zap, FileText, RefreshCw, Loader2 } from 'lucide-react';
import { Layout } from '@/components/Layout';
import { StatusBadge } from '@/components/StatusBadge';
import { Skeleton } from '@/components/Skeleton';
import { Tilt3DCard } from '@/components/Tilt3DCard';
import { useToast } from '@/context/ToastContext';
import { apiRequest } from '@/services/api';
import { AWSServiceStatus } from '@/types';
import { formatBytes, formatDateTime } from '@/lib/utils';

export function AWSServices() {
  const { addToast } = useToast();
  const [status, setStatus] = useState<AWSServiceStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [region, setRegion] = useState('ap-south-1');
  const [bucket, setBucket] = useState('eventflow-datasets-vasu-2026');
  const [table, setTable] = useState('EventFlow_Analyses');
  const [storageMode, setStorageMode] = useState<'auto' | 'aws' | 'local'>('auto');

  const loadStatus = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<AWSServiceStatus>('/aws/status');
      setStatus(res);
      setRegion(res.region);
      setBucket(res.s3.bucket_name);
      setTable(res.dynamodb.table_name);
    } catch (err: any) {
      addToast(err.message || 'Failed to fetch AWS status', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiRequest<{ message: string; status: AWSServiceStatus }>('/aws/config', {
        method: 'PUT',
        body: JSON.stringify({
          aws_region: region,
          s3_bucket: bucket,
          dynamodb_table: table,
          storage_mode: storageMode,
        }),
      });
      setStatus(res.status);
      addToast(res.message, 'success');
    } catch (err: any) {
      addToast(err.message || 'Failed to update AWS configuration', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Layout title="AWS Pipeline">
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-[#0F172A]">AWS Commerce Pipeline Infrastructure</h2>
            <p className="text-sm text-[#64748B] mt-1">
              Live status for Amazon S3, AWS Lambda, Amazon DynamoDB, AWS IAM, CloudWatch Logs, and EC2.
            </p>
          </div>
          <div className="flex items-center gap-3">
            {status && (
              <span className="text-xs px-3 py-1.5 rounded-lg bg-white border border-[#E2E8F0] text-[#64748B]">
                Mode: <strong className="text-[#0F172A]">{status.mode_label}</strong>
              </span>
            )}
            <button onClick={loadStatus} disabled={loading} className="ef-btn-secondary">
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh Status
            </button>
          </div>
        </div>

        {loading && !status ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-52" />
            ))}
          </div>
        ) : status ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {/* S3 */}
            <Tilt3DCard intensity={5}>
              <div className="ef-card p-6 space-y-4 h-full">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-[#22C55E]/15 text-[#16A34A] flex items-center justify-center">
                      <HardDrive className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-[#0F172A]">Amazon S3</h3>
                      <p className="text-xs text-[#64748B]">Dataset storage</p>
                    </div>
                  </div>
                  <StatusBadge status={status.s3.status} />
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                    <span className="text-[#64748B]">Bucket</span>
                    <p className="font-mono text-[#0F172A] mt-0.5 truncate">{status.s3.bucket_name}</p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                    <span className="text-[#64748B]">Files</span>
                    <p className="font-mono text-[#0F172A] mt-0.5">{status.s3.file_count} files</p>
                  </div>
                </div>
                <p className="text-xs text-[#64748B]">{status.s3.message}</p>
                {status.s3.files.length > 0 && (
                  <div className="max-h-24 overflow-y-auto space-y-1 border-t border-[#E2E8F0] pt-2">
                    {status.s3.files.slice(0, 4).map((f) => (
                      <div key={f.key} className="flex items-center justify-between text-xs text-[#64748B]">
                        <span className="font-mono truncate max-w-[70%]">{f.key}</span>
                        <span>{formatBytes(f.size)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Tilt3DCard>

            {/* AWS Lambda */}
            {status.lambda && (
              <Tilt3DCard intensity={5}>
                <div className="ef-card p-6 space-y-4 h-full">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-[#8B5CF6]/15 text-[#8B5CF6] flex items-center justify-center">
                        <Zap className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="font-semibold text-[#0F172A]">AWS Lambda</h3>
                        <p className="text-xs text-[#64748B]">Validation &amp; aggregation</p>
                      </div>
                    </div>
                    <StatusBadge status={status.lambda.status} />
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                      <span className="text-[#64748B]">Function</span>
                      <p className="font-mono text-[#0F172A] mt-0.5 truncate">{status.lambda.function_name}</p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                      <span className="text-[#64748B]">Runtime</span>
                      <p className="font-mono text-[#0F172A] mt-0.5 truncate">{status.lambda.runtime}</p>
                    </div>
                  </div>
                  <p className="text-xs text-[#64748B]">{status.lambda.message}</p>
                </div>
              </Tilt3DCard>
            )}

            {/* DynamoDB */}
            <Tilt3DCard intensity={5}>
              <div className="ef-card p-6 space-y-4 h-full">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-[#3B82F6]/15 text-[#2563EB] flex items-center justify-center">
                      <Database className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-[#0F172A]">Amazon DynamoDB</h3>
                      <p className="text-xs text-[#64748B]">Grouped results store</p>
                    </div>
                  </div>
                  <StatusBadge status={status.dynamodb.status} />
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                    <span className="text-[#64748B]">Table</span>
                    <p className="font-mono text-[#0F172A] mt-0.5 truncate">{status.dynamodb.table_name}</p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                    <span className="text-[#64748B]">Records</span>
                    <p className="font-mono text-[#0F172A] mt-0.5">{status.dynamodb.stored_records}</p>
                  </div>
                </div>
                <p className="text-xs text-[#64748B]">{status.dynamodb.message}</p>
              </div>
            </Tilt3DCard>

            {/* IAM */}
            <Tilt3DCard intensity={5}>
              <div className="ef-card p-6 space-y-4 h-full">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-[#8B5CF6]/15 text-[#8B5CF6] flex items-center justify-center">
                      <ShieldCheck className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-[#0F172A]">AWS IAM</h3>
                      <p className="text-xs text-[#64748B]">Role permissions</p>
                    </div>
                  </div>
                  <StatusBadge status={status.iam.status} />
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                    <span className="text-[#64748B]">IAM Role</span>
                    <p className="font-mono text-[#0F172A] mt-0.5 truncate">{status.iam.role_name}</p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                    <span className="text-[#64748B]">Permissions</span>
                    <p className="text-[#0F172A] mt-0.5 truncate">{status.iam.permission_status}</p>
                  </div>
                </div>
                <p className="text-xs text-[#64748B]">{status.iam.message}</p>
              </div>
            </Tilt3DCard>

            {/* CloudWatch */}
            {status.cloudwatch && (
              <Tilt3DCard intensity={5}>
                <div className="ef-card p-6 space-y-4 h-full">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-[#3B82F6]/15 text-[#2563EB] flex items-center justify-center">
                        <FileText className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="font-semibold text-[#0F172A]">Amazon CloudWatch</h3>
                        <p className="text-xs text-[#64748B]">Processing summaries</p>
                      </div>
                    </div>
                    <StatusBadge status={status.cloudwatch.status} />
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                      <span className="text-[#64748B]">Log Group</span>
                      <p className="font-mono text-[#0F172A] mt-0.5 truncate">{status.cloudwatch.log_group}</p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                      <span className="text-[#64748B]">Status</span>
                      <p className="text-[#0F172A] mt-0.5 truncate">{status.cloudwatch.logging_status}</p>
                    </div>
                  </div>
                  <p className="text-xs text-[#64748B]">{status.cloudwatch.message}</p>
                </div>
              </Tilt3DCard>
            )}

            {/* EC2 */}
            <Tilt3DCard intensity={5}>
              <div className="ef-card p-6 space-y-4 h-full">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-[#F59E0B]/15 text-[#D97706] flex items-center justify-center">
                      <Server className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-[#0F172A]">Amazon EC2</h3>
                      <p className="text-xs text-[#64748B]">Backend host</p>
                    </div>
                  </div>
                  <StatusBadge status={status.ec2.status} />
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                    <span className="text-[#64748B]">Instance ID</span>
                    <p className="font-mono text-[#0F172A] mt-0.5 truncate">{status.ec2.instance_id}</p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                    <span className="text-[#64748B]">State</span>
                    <p className="font-mono text-[#0F172A] mt-0.5">{status.ec2.instance_state}</p>
                  </div>
                </div>
                <p className="text-xs text-[#64748B]">{status.ec2.message}</p>
              </div>
            </Tilt3DCard>
          </div>
        ) : null}

        {/* AWS Configuration Form */}
        <form onSubmit={handleSaveConfig} className="ef-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-[#0F172A]">AWS Runtime Configuration</h3>
              <p className="text-xs text-[#64748B]">
                Credentials are managed securely on the backend via IAM instance profile or environment variables.
              </p>
            </div>
            {status && (
              <span className="text-xs text-[#64748B]">
                Last checked: {formatDateTime(status.checked_at)}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#64748B]">AWS Region</label>
              <input value={region} onChange={(e) => setRegion(e.target.value)} className="ef-input" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#64748B]">S3 Bucket Name</label>
              <input value={bucket} onChange={(e) => setBucket(e.target.value)} className="ef-input" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#64748B]">DynamoDB Analyses Table</label>
              <input value={table} onChange={(e) => setTable(e.target.value)} className="ef-input" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#64748B]">Storage Mode</label>
              <select
                value={storageMode}
                onChange={(e) => setStorageMode(e.target.value as 'auto' | 'aws' | 'local')}
                className="ef-input"
              >
                <option value="auto">Auto (AWS if available, else Local)</option>
                <option value="local">Local Development Storage</option>
                <option value="aws">Force AWS (S3 + DynamoDB)</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end">
            <button type="submit" disabled={saving} className="ef-btn-primary">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              Save &amp; Test Connection
            </button>
          </div>
        </form>
      </div>
    </Layout>
  );
}
