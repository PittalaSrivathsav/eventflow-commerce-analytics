import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, FileSpreadsheet, FileJson, FileText, UploadCloud } from 'lucide-react';
import { Layout } from '@/components/Layout';
import { Skeleton } from '@/components/Skeleton';
import { useToast } from '@/context/ToastContext';
import { apiRequest, downloadFileWithAuth } from '@/services/api';
import { AnalysisRecord } from '@/types';
import { formatDateTime, formatINR, formatNumber } from '@/lib/utils';

export function Reports() {
  const { addToast } = useToast();
  const [analyses, setAnalyses] = useState<AnalysisRecord[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const res = await apiRequest<{ analyses: AnalysisRecord[] }>('/analysis');
        setAnalyses(res.analyses);
        if (res.analyses.length > 0) {
          setSelectedId(res.analyses[0].analysis_id);
        }
      } catch (err: any) {
        addToast(err.message || 'Failed to load reports', 'error');
      } finally {
        setLoading(false);
      }
    }
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const current = analyses.find((a) => a.analysis_id === selectedId) || null;

  const handleExport = async (fmt: 'csv' | 'json' | 'pdf') => {
    if (!current) return;
    try {
      await downloadFileWithAuth(
        `/analysis/${current.analysis_id}/export?format=${fmt}`,
        `eventflow_${current.dataset_name}_report.${fmt}`
      );
      addToast(`Downloaded ${fmt.toUpperCase()} report.`, 'success');
    } catch (err: any) {
      addToast(err.message || 'Export failed', 'error');
    }
  };

  return (
    <Layout title="Sales Reports">
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-[#0F172A]">E-Commerce Sales &amp; Payment Reports</h2>
            <p className="text-sm text-[#64748B] mt-1">
              Export CSV, JSON, and PDF reports with product category sales, hourly/daily summaries, and payment failure metrics.
            </p>
          </div>
          {current && (
            <div className="flex flex-wrap items-center gap-2">
              <button onClick={() => handleExport('csv')} className="ef-btn-secondary">
                <FileSpreadsheet className="w-4 h-4 text-[#16A34A]" />
                Download CSV
              </button>
              <button onClick={() => handleExport('json')} className="ef-btn-secondary">
                <FileJson className="w-4 h-4 text-[#D97706]" />
                Download JSON
              </button>
              <button onClick={() => handleExport('pdf')} className="ef-btn-primary">
                <FileText className="w-4 h-4" />
                Download PDF
              </button>
            </div>
          )}
        </div>

        {loading ? (
          <Skeleton className="h-64" />
        ) : !current ? (
          <div className="ef-card p-12 text-center space-y-3">
            <Download className="w-10 h-10 text-[#2563EB] mx-auto" />
            <h3 className="text-lg font-semibold text-[#0F172A]">No reports available yet</h3>
            <p className="text-sm text-[#64748B]">
              Upload an e-commerce dataset to generate downloadable sales and payment reports.
            </p>
            <div className="pt-2">
              <Link to="/upload" className="ef-btn-primary">
                <UploadCloud className="w-4 h-4" />
                Upload Event Data
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div className="ef-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#64748B]">Select Analysis Run</label>
                <select
                  value={selectedId}
                  onChange={(e) => setSelectedId(e.target.value)}
                  className="ef-input max-w-md"
                >
                  {analyses.map((a) => (
                    <option key={a.analysis_id} value={a.analysis_id}>
                      {a.dataset_name} — {formatDateTime(a.created_at)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="text-sm text-[#64748B] sm:text-right">
                <p>
                  Dataset: <span className="text-[#0F172A] font-medium">{current.dataset_name}</span>
                </p>
                <p className="text-xs mt-0.5">Generated: {formatDateTime(current.created_at)}</p>
              </div>
            </div>

            {/* Summary KPIs */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
              <div className="ef-card p-4">
                <p className="text-xs text-[#64748B]">Total Orders</p>
                <p className="text-xl font-bold text-[#0F172A] mt-1">
                  {formatNumber(current.results.summary.total_orders)}
                </p>
              </div>
              <div className="ef-card p-4">
                <p className="text-xs text-[#64748B]">Sales Revenue</p>
                <p className="text-xl font-bold text-[#2563EB] mt-1">
                  {formatINR(current.results.summary.total_sales_revenue)}
                </p>
              </div>
              <div className="ef-card p-4">
                <p className="text-xs text-[#64748B]">Avg Order Value</p>
                <p className="text-xl font-bold text-[#8B5CF6] mt-1">
                  {formatINR(current.results.summary.average_order_value)}
                </p>
              </div>
              <div className="ef-card p-4">
                <p className="text-xs text-[#64748B]">Refunds ({current.results.summary.total_refunds})</p>
                <p className="text-xl font-bold text-[#D97706] mt-1">
                  {formatINR(current.results.summary.total_refund_value)}
                </p>
              </div>
              <div className="ef-card p-4">
                <p className="text-xs text-[#64748B]">Net Revenue</p>
                <p className="text-xl font-bold text-[#16A34A] mt-1">
                  {formatINR(current.results.summary.net_revenue)}
                </p>
              </div>
            </div>

            {/* Product Category Sales & Payment Failure Statistics */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="ef-card overflow-hidden">
                <div className="p-4 border-b border-[#E2E8F0]">
                  <h3 className="text-base font-semibold text-[#0F172A]">Product Category Sales</h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-[#F8FAFC] text-xs uppercase text-[#64748B] border-b border-[#E2E8F0]">
                      <tr>
                        <th className="px-4 py-3">Category</th>
                        <th className="px-4 py-3 text-right">Orders</th>
                        <th className="px-4 py-3 text-right">Revenue (₹)</th>
                        <th className="px-4 py-3 text-right">Events</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {current.results.by_category.map((row) => (
                        <tr key={row.name}>
                          <td className="px-4 py-2.5 font-medium">{row.name}</td>
                          <td className="px-4 py-2.5 text-right font-mono">{row.orders ?? 0}</td>
                          <td className="px-4 py-2.5 text-right font-mono text-[#2563EB]">
                            {formatINR(row.revenue ?? 0)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono">{row.count}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="ef-card overflow-hidden">
                <div className="p-4 border-b border-[#E2E8F0]">
                  <h3 className="text-base font-semibold text-[#0F172A]">Payment Failure &amp; Success Statistics</h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-[#F8FAFC] text-xs uppercase text-[#64748B] border-b border-[#E2E8F0]">
                      <tr>
                        <th className="px-4 py-3">Payment Status</th>
                        <th className="px-4 py-3 text-right">Count</th>
                        <th className="px-4 py-3 text-right">Value (₹)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {(current.results.payment_stats || []).map((row) => (
                        <tr key={row.name}>
                          <td className="px-4 py-2.5 font-medium">{row.name}</td>
                          <td className="px-4 py-2.5 text-right font-mono">{row.count}</td>
                          <td className="px-4 py-2.5 text-right font-mono">{formatINR(row.value)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Hourly & Daily Summaries */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="ef-card overflow-hidden">
                <div className="p-4 border-b border-[#E2E8F0]">
                  <h3 className="text-base font-semibold text-[#0F172A]">Hourly Order &amp; Revenue Summary</h3>
                </div>
                <div className="overflow-x-auto max-h-72">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-[#F8FAFC] text-xs uppercase text-[#64748B] border-b border-[#E2E8F0]">
                      <tr>
                        <th className="px-4 py-3">Interval</th>
                        <th className="px-4 py-3 text-right">Orders</th>
                        <th className="px-4 py-3 text-right">Revenue (₹)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {current.results.by_hour.map((row) => (
                        <tr key={row.interval}>
                          <td className="px-4 py-2 font-mono text-xs">{row.interval}</td>
                          <td className="px-4 py-2 text-right font-mono">{row.orders ?? 0}</td>
                          <td className="px-4 py-2 text-right font-mono text-[#2563EB]">
                            {formatINR(row.revenue ?? 0)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="ef-card overflow-hidden">
                <div className="p-4 border-b border-[#E2E8F0]">
                  <h3 className="text-base font-semibold text-[#0F172A]">Daily Order &amp; Revenue Summary</h3>
                </div>
                <div className="overflow-x-auto max-h-72">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-[#F8FAFC] text-xs uppercase text-[#64748B] border-b border-[#E2E8F0]">
                      <tr>
                        <th className="px-4 py-3">Date</th>
                        <th className="px-4 py-3 text-right">Orders</th>
                        <th className="px-4 py-3 text-right">Revenue (₹)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {current.results.by_day.map((row) => (
                        <tr key={row.date}>
                          <td className="px-4 py-2 font-mono text-xs">{row.date}</td>
                          <td className="px-4 py-2 text-right font-mono">{row.orders ?? 0}</td>
                          <td className="px-4 py-2 text-right font-mono text-[#2563EB]">
                            {formatINR(row.revenue ?? 0)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </Layout>
  );
}
