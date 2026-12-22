import { useEffect, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  Play,
  RotateCcw,
  Download,
  Loader2,
  Filter,
  BarChart3,
  UploadCloud,
  Trash2,
  FileText,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
} from 'recharts';
import { Layout } from '@/components/Layout';
import { useToast } from '@/context/ToastContext';
import { apiRequest, downloadFileWithAuth } from '@/services/api';
import { AnalysisRecord, Dataset } from '@/types';
import { formatINR, formatNumber } from '@/lib/utils';

const COLORS = ['#3B82F6', '#8B5CF6', '#22C55E', '#F59E0B', '#EC4899', '#06B6D4'];

export function EventAnalysis() {
  const [searchParams] = useSearchParams();
  const { addToast } = useToast();

  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [selectedDatasetId, setSelectedDatasetId] = useState(searchParams.get('datasetId') || '');
  const [category, setCategory] = useState('All');
  const [eventType, setEventType] = useState('All');
  const [status, setStatus] = useState('All');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [groupBy, setGroupBy] = useState<string[]>(['category', 'event_type', 'status', 'hour', 'day']);

  const [analysis, setAnalysis] = useState<AnalysisRecord | null>(null);
  const [loadingDatasets, setLoadingDatasets] = useState(true);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const res = await apiRequest<{ datasets: Dataset[] }>('/datasets');
        setDatasets(res.datasets);
        const initialId = searchParams.get('datasetId') || res.datasets[0]?.dataset_id || '';
        setSelectedDatasetId(initialId);

        const analysisId = searchParams.get('analysisId');
        if (analysisId) {
          const aRes = await apiRequest<{ analysis: AnalysisRecord }>(`/analysis/${analysisId}`);
          setAnalysis(aRes.analysis);
          setSelectedDatasetId(aRes.analysis.dataset_id);
        } else if (initialId) {
          await executeAnalysis(initialId, 'All', 'All', 'All', '', '', ['category', 'event_type', 'status', 'hour', 'day'], false);
        }
      } catch (err: any) {
        addToast(err.message || 'Failed to load datasets', 'error');
      } finally {
        setLoadingDatasets(false);
      }
    }
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const executeAnalysis = async (
    dsId = selectedDatasetId,
    cat = category,
    et = eventType,
    st = status,
    sDate = startDate,
    eDate = endDate,
    grp = groupBy,
    saveHistory = true
  ) => {
    if (!dsId) return;
    setRunning(true);
    try {
      const res = await apiRequest<{ analysis: AnalysisRecord }>('/analysis/run', {
        method: 'POST',
        body: JSON.stringify({
          dataset_id: dsId,
          category: cat,
          event_type: et,
          status: st,
          start_date: sDate || null,
          end_date: eDate || null,
          group_by: grp.length > 0 ? grp : ['category'],
          save_history: saveHistory,
        }),
      });
      setAnalysis(res.analysis);
      if (saveHistory) {
        addToast('Commerce analysis completed and saved to history.', 'success');
      }
    } catch (err: any) {
      addToast(err.message || 'Analysis failed', 'error');
    } finally {
      setRunning(false);
    }
  };

  const toggleGroup = (key: string) => {
    setGroupBy((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  const resetFilters = () => {
    setCategory('All');
    setEventType('All');
    setStatus('All');
    setStartDate('');
    setEndDate('');
    const defaultGrp = ['category', 'event_type', 'status', 'hour', 'day'];
    setGroupBy(defaultGrp);
    if (selectedDatasetId) {
      executeAnalysis(selectedDatasetId, 'All', 'All', 'All', '', '', defaultGrp, false);
    }
  };

  const handleDownloadReport = async (fmt: 'csv' | 'pdf') => {
    if (!analysis) return;
    const filename = `eventflow_${analysis.dataset_name}_report.${fmt}`;
    try {
      await downloadFileWithAuth(`/analysis/${analysis.analysis_id}/export?format=${fmt}`, filename);
      addToast(`Downloaded ${fmt.toUpperCase()} report.`, 'success');
    } catch {
      try {
        await downloadFileWithAuth(`/datasets/${selectedDatasetId}/report?format=${fmt}`, filename);
        addToast(`Downloaded ${fmt.toUpperCase()} report.`, 'success');
      } catch (err: any) {
        addToast(err.message || 'Failed to download report.', 'error');
      }
    }
  };

  const handleDeleteCurrentDataset = async () => {
    const currentDs = datasets.find((d) => d.dataset_id === selectedDatasetId);
    if (!currentDs) return;
    if (!window.confirm(`Delete dataset "${currentDs.dataset_name}" and all its analyses?`)) return;
    try {
      await apiRequest(`/datasets/${currentDs.dataset_id}`, { method: 'DELETE' });
      addToast(`Deleted '${currentDs.dataset_name}'.`, 'success');
      const remaining = datasets.filter((d) => d.dataset_id !== currentDs.dataset_id);
      setDatasets(remaining);
      if (remaining.length > 0) {
        const nextId = remaining[0].dataset_id;
        setSelectedDatasetId(nextId);
        await executeAnalysis(nextId, 'All', 'All', 'All', '', '', groupBy, false);
      } else {
        setSelectedDatasetId('');
        setAnalysis(null);
      }
    } catch (err: any) {
      addToast(err.message || 'Failed to delete dataset', 'error');
    }
  };

  const results = analysis?.results;
  const summary = results?.summary;

  return (
    <Layout title="Commerce Analytics">
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-[#0F172A]">E-Commerce Event Grouping &amp; Sales Analysis</h2>
            <p className="text-sm text-[#64748B] mt-1">
              Filter by product category, event type, status, and date range to inspect orders, INR revenue, and funnels.
            </p>
          </div>
          {analysis && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => handleDownloadReport('csv')}
                className="ef-btn-secondary"
              >
                <Download className="w-4 h-4" />
                Download CSV Report
              </button>
              <button
                onClick={() => handleDownloadReport('pdf')}
                className="ef-btn-primary"
              >
                <FileText className="w-4 h-4" />
                Download PDF Report
              </button>
              <button
                onClick={handleDeleteCurrentDataset}
                className="inline-flex items-center justify-center gap-2 bg-[#FEE2E2] hover:bg-[#FECACA] text-[#B91C1C] font-medium text-sm px-4 py-2.5 rounded-full border border-[#FECACA] transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                Delete Dataset
              </button>
            </div>
          )}
        </div>

        {!loadingDatasets && datasets.length === 0 ? (
          <div className="ef-card p-12 text-center space-y-3">
            <BarChart3 className="w-10 h-10 text-[#2563EB] mx-auto" />
            <h3 className="text-lg font-semibold text-[#0F172A]">No datasets available</h3>
            <p className="text-sm text-[#64748B]">
              Upload a JSON or CSV e-commerce dataset first to run grouping and revenue analytics.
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
            {/* Filters Panel */}
            <div className="ef-card p-5 space-y-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
                <Filter className="w-4 h-4 text-[#2563EB]" />
                Filters &amp; Grouping Configuration
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#64748B]">Dataset</label>
                  <select
                    value={selectedDatasetId}
                    onChange={(e) => setSelectedDatasetId(e.target.value)}
                    className="ef-input"
                  >
                    {datasets.map((d) => (
                      <option key={d.dataset_id} value={d.dataset_id}>
                        {d.dataset_name} ({d.valid_records} rows)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#64748B]">Product Category</label>
                  <select value={category} onChange={(e) => setCategory(e.target.value)} className="ef-input">
                    <option value="All">All Categories</option>
                    {(results?.available_categories || []).map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#64748B]">Event Type</label>
                  <select value={eventType} onChange={(e) => setEventType(e.target.value)} className="ef-input">
                    <option value="All">All Event Types</option>
                    {(results?.available_event_types || []).map((et) => (
                      <option key={et} value={et}>{et}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#64748B]">Status</label>
                  <select value={status} onChange={(e) => setStatus(e.target.value)} className="ef-input">
                    <option value="All">All Statuses</option>
                    {(results?.available_statuses || []).map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#64748B]">Start Date</label>
                  <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="ef-input" />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#64748B]">End Date</label>
                  <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="ef-input" />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-[#E2E8F0]">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="text-xs font-medium text-[#64748B]">Group by:</span>
                  {[
                    { key: 'category', label: 'Category' },
                    { key: 'event_type', label: 'Event Type' },
                    { key: 'status', label: 'Status' },
                    { key: 'hour', label: 'Hour' },
                    { key: 'day', label: 'Day' },
                  ].map((opt) => (
                    <label
                      key={opt.key}
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                        groupBy.includes(opt.key)
                          ? 'bg-[#3B82F6]/15 border-[#3B82F6]/40 text-[#2563EB]'
                          : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#64748B]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={groupBy.includes(opt.key)}
                        onChange={() => toggleGroup(opt.key)}
                        className="sr-only"
                      />
                      {opt.label}
                    </label>
                  ))}
                </div>

                <div className="flex items-center gap-2.5">
                  <button onClick={resetFilters} className="ef-btn-secondary">
                    <RotateCcw className="w-4 h-4" />
                    Reset Filters
                  </button>
                  <button
                    onClick={() => executeAnalysis()}
                    disabled={running || !selectedDatasetId}
                    className="ef-btn-primary"
                  >
                    {running ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Analyzing...
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4" />
                        Analyze Events
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* E-Commerce Summary Cards */}
            {summary && (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                <div className="ef-card p-4">
                  <p className="text-xs text-[#64748B]">Total Orders</p>
                  <p className="text-2xl font-bold text-[#0F172A] mt-1">{formatNumber(summary.total_orders)}</p>
                </div>
                <div className="ef-card p-4">
                  <p className="text-xs text-[#64748B]">Sales Revenue (₹)</p>
                  <p className="text-2xl font-bold text-[#2563EB] mt-1">{formatINR(summary.total_sales_revenue)}</p>
                </div>
                <div className="ef-card p-4">
                  <p className="text-xs text-[#64748B]">Avg Order Value (₹)</p>
                  <p className="text-2xl font-bold text-[#8B5CF6] mt-1">{formatINR(summary.average_order_value)}</p>
                </div>
                <div className="ef-card p-4">
                  <p className="text-xs text-[#64748B]">Refunds ({summary.total_refunds})</p>
                  <p className="text-2xl font-bold text-[#D97706] mt-1">{formatINR(summary.total_refund_value)}</p>
                </div>
                <div className="ef-card p-4">
                  <p className="text-xs text-[#64748B]">Net Revenue (₹)</p>
                  <p className="text-2xl font-bold text-[#16A34A] mt-1">{formatINR(summary.net_revenue)}</p>
                </div>
              </div>
            )}

            {/* Charts */}
            {results && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {results.by_category.length > 0 && (
                  <div className="ef-card p-5">
                    <h3 className="text-base font-semibold text-[#0F172A] mb-4">Category Sales Revenue (₹)</h3>
                    <div className="h-72">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={results.by_category}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                          <XAxis dataKey="name" stroke="#64748B" fontSize={12} />
                          <YAxis stroke="#64748B" fontSize={12} />
                          <Tooltip formatter={(val: number) => [formatINR(val), 'Revenue']} />
                          <Bar dataKey="revenue" name="Revenue (₹)" fill="#3B82F6" radius={[6, 6, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}

                {results.by_event_type.length > 0 && (
                  <div className="ef-card p-5">
                    <h3 className="text-base font-semibold text-[#0F172A] mb-4">Event Type Breakdown</h3>
                    <div className="h-72">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={results.by_event_type}
                            dataKey="count"
                            nameKey="name"
                            cx="50%"
                            cy="50%"
                            innerRadius={55}
                            outerRadius={90}
                            label
                          >
                            {results.by_event_type.map((_, idx) => (
                              <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}

                {results.by_hour.length > 0 && (
                  <div className="ef-card p-5">
                    <h3 className="text-base font-semibold text-[#0F172A] mb-4">Hourly Order &amp; Event Activity</h3>
                    <div className="h-72">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={results.by_hour}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                          <XAxis dataKey="interval" stroke="#64748B" fontSize={11} />
                          <YAxis stroke="#64748B" fontSize={11} />
                          <Tooltip />
                          <Bar dataKey="orders" name="Orders" fill="#8B5CF6" radius={[6, 6, 0, 0]} />
                          <Bar dataKey="count" name="Events" fill="#3B82F6" radius={[6, 6, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}

                {results.by_day.length > 0 && (
                  <div className="ef-card p-5">
                    <h3 className="text-base font-semibold text-[#0F172A] mb-4">Daily Sales Revenue Trend (₹)</h3>
                    <div className="h-72">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={results.by_day}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                          <XAxis dataKey="date" stroke="#64748B" fontSize={11} />
                          <YAxis stroke="#64748B" fontSize={11} />
                          <Tooltip formatter={(val: number) => [formatINR(val), 'Revenue']} />
                          <Line type="monotone" dataKey="revenue" name="Revenue (₹)" stroke="#22C55E" strokeWidth={2.5} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Category Table */}
            {results && results.by_category.length > 0 && (
              <div className="ef-card overflow-hidden">
                <div className="p-4 border-b border-[#E2E8F0]">
                  <h3 className="text-base font-semibold text-[#0F172A]">Product Category Sales &amp; Event Metrics</h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-[#F8FAFC] text-xs uppercase text-[#64748B] border-b border-[#E2E8F0]">
                      <tr>
                        <th className="px-4 py-3">Category</th>
                        <th className="px-4 py-3 text-right">Events</th>
                        <th className="px-4 py-3 text-right">Orders</th>
                        <th className="px-4 py-3 text-right">Sales Revenue (₹)</th>
                        <th className="px-4 py-3 text-right">Avg Value</th>
                        <th className="px-4 py-3 text-right">Share</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {results.by_category.map((row) => (
                        <tr key={row.name} className="hover:bg-[#F8FAFC]">
                          <td className="px-4 py-3 font-medium text-[#0F172A]">{row.name}</td>
                          <td className="px-4 py-3 text-right font-mono">{row.count}</td>
                          <td className="px-4 py-3 text-right font-mono">{row.orders ?? 0}</td>
                          <td className="px-4 py-3 text-right font-mono text-[#2563EB]">{formatINR(row.revenue ?? 0)}</td>
                          <td className="px-4 py-3 text-right font-mono">{formatNumber(row.average_value)}</td>
                          <td className="px-4 py-3 text-right font-mono">{row.percentage}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </Layout>
  );
}
