import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Search,
  Eye,
  BarChart3,
  Download,
  Trash2,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  X,
  UploadCloud,
  FileSpreadsheet,
} from 'lucide-react';
import { Layout } from '@/components/Layout';
import { StatusBadge } from '@/components/StatusBadge';
import { Skeleton } from '@/components/Skeleton';
import { useToast } from '@/context/ToastContext';
import { apiRequest, downloadFileWithAuth } from '@/services/api';
import { Dataset } from '@/types';
import { formatBytes, formatDateTime } from '@/lib/utils';

export function AnalysisHistory() {
  const [searchParams] = useSearchParams();
  const { addToast } = useToast();

  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(searchParams.get('q') || '');
  const [statusFilter, setStatusFilter] = useState('All');
  const [dateFilter, setDateFilter] = useState('');
  const [sortField, setSortField] = useState<'uploaded_at' | 'dataset_name' | 'total_records'>('uploaded_at');
  const [sortAsc, setSortAsc] = useState(false);
  const [page, setPage] = useState(1);
  const [detailModal, setDetailModal] = useState<Dataset | null>(null);

  const pageSize = 8;

  const fetchDatasets = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ datasets: Dataset[] }>('/datasets');
      setDatasets(res.datasets);
    } catch (err: any) {
      addToast(err.message || 'Failed to load history', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDatasets();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleDownload = async (endpoint: string, filename: string, label: string) => {
    try {
      await downloadFileWithAuth(endpoint, filename);
      addToast(`Downloaded ${label}.`, 'success');
    } catch (err: any) {
      addToast(err.message || `Failed to download ${label}.`, 'error');
    }
  };

  const handleDelete = async (ds: Dataset) => {
    if (!window.confirm(`Delete dataset "${ds.dataset_name}" and its analyses?`)) return;
    try {
      await apiRequest(`/datasets/${ds.dataset_id}`, { method: 'DELETE' });
      addToast(`Deleted '${ds.dataset_name}'.`, 'success');
      setDatasets((prev) => prev.filter((item) => item.dataset_id !== ds.dataset_id));
    } catch (err: any) {
      addToast(err.message || 'Delete failed', 'error');
    }
  };

  const filtered = useMemo(() => {
    return datasets
      .filter((d) => {
        const matchesSearch =
          !search.trim() ||
          d.dataset_name.toLowerCase().includes(search.toLowerCase()) ||
          d.file_name.toLowerCase().includes(search.toLowerCase());
        const matchesStatus =
          statusFilter === 'All' ||
          d.processing_status.toLowerCase() === statusFilter.toLowerCase() ||
          d.validation_status.toLowerCase() === statusFilter.toLowerCase();
        const matchesDate = !dateFilter || d.uploaded_at.startsWith(dateFilter);
        return matchesSearch && matchesStatus && matchesDate;
      })
      .sort((a, b) => {
        const valA = a[sortField];
        const valB = b[sortField];
        if (typeof valA === 'number' && typeof valB === 'number') {
          return sortAsc ? valA - valB : valB - valA;
        }
        return sortAsc
          ? String(valA).localeCompare(String(valB))
          : String(valB).localeCompare(String(valA));
      });
  }, [datasets, search, statusFilter, dateFilter, sortField, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const toggleSort = (field: 'uploaded_at' | 'dataset_name' | 'total_records') => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  return (
    <Layout title="Analysis History">
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-[#0F172A]">Dataset &amp; Analysis History</h2>
            <p className="text-sm text-[#64748B] mt-1">
              Manage uploaded datasets, inspect validation metrics, and reopen analyses.
            </p>
          </div>
          <Link to="/upload" className="ef-btn-primary">
            <UploadCloud className="w-4 h-4" />
            Upload New Dataset
          </Link>
        </div>

        {/* Filters */}
        <div className="ef-card p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div className="relative sm:col-span-2">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by dataset or file name..."
              className="ef-input pl-10"
            />
          </div>
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => {
              setDateFilter(e.target.value);
              setPage(1);
            }}
            className="ef-input"
          />
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="ef-input"
          >
            <option value="All">All Statuses</option>
            <option value="Processed">Processed</option>
            <option value="Valid">Valid</option>
            <option value="Partial">Partial</option>
          </select>
        </div>

        {/* Table */}
        <div className="ef-card overflow-hidden">
          {loading ? (
            <div className="p-6 space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-12" />
              ))}
            </div>
          ) : paginated.length === 0 ? (
            <div className="p-12 text-center text-sm text-[#64748B]">
              No datasets match your filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F8FAFC] text-xs uppercase text-[#64748B] border-b border-[#E2E8F0]">
                  <tr>
                    <th className="px-4 py-3">
                      <button
                        onClick={() => toggleSort('dataset_name')}
                        className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                      >
                        Dataset Name <ArrowUpDown className="w-3.5 h-3.5" />
                      </button>
                    </th>
                    <th className="px-4 py-3">File Type</th>
                    <th className="px-4 py-3">
                      <button
                        onClick={() => toggleSort('uploaded_at')}
                        className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                      >
                        Upload Date <ArrowUpDown className="w-3.5 h-3.5" />
                      </button>
                    </th>
                    <th className="px-4 py-3 text-right">
                      <button
                        onClick={() => toggleSort('total_records')}
                        className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                      >
                        Total <ArrowUpDown className="w-3.5 h-3.5" />
                      </button>
                    </th>
                    <th className="px-4 py-3 text-right">Valid</th>
                    <th className="px-4 py-3 text-right">Invalid</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {paginated.map((ds) => (
                    <tr key={ds.dataset_id} className="hover:bg-[#F1F5F9]/30">
                      <td className="px-4 py-3">
                        <p className="font-medium text-[#0F172A]">{ds.dataset_name}</p>
                        <p className="text-xs text-[#64748B]">{ds.file_name}</p>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">{ds.file_type}</td>
                      <td className="px-4 py-3 text-xs text-[#64748B]">
                        {formatDateTime(ds.uploaded_at)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono">{ds.total_records}</td>
                      <td className="px-4 py-3 text-right font-mono text-[#16A34A]">{ds.valid_records}</td>
                      <td className="px-4 py-3 text-right font-mono text-[#DC2626]">{ds.invalid_records}</td>
                      <td className="px-4 py-3">
                        <StatusBadge status={ds.processing_status} />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => setDetailModal(ds)}
                            title="View Details"
                            className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9]"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <Link
                            to={`/analysis?datasetId=${ds.dataset_id}`}
                            title="View Analysis"
                            className="p-1.5 rounded-lg text-[#2563EB] hover:bg-[#3B82F6]/15"
                          >
                            <BarChart3 className="w-4 h-4" />
                          </Link>
                          <button
                            onClick={() =>
                              handleDownload(
                                `/datasets/${ds.dataset_id}/report?format=csv`,
                                `eventflow_${ds.dataset_name}_report.csv`,
                                'CSV report'
                              )
                            }
                            title="Download Report (CSV)"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#16A34A] hover:bg-[#22C55E]/10"
                          >
                            <FileSpreadsheet className="w-3.5 h-3.5" />
                            Report
                          </button>
                          <button
                            onClick={() =>
                              handleDownload(`/datasets/${ds.dataset_id}/download`, ds.file_name, 'dataset')
                            }
                            title="Download Raw Dataset"
                            className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9]"
                          >
                            <Download className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDelete(ds)}
                            title="Delete Dataset"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#DC2626] hover:bg-[#EF4444]/10"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          {filtered.length > pageSize && (
            <div className="px-4 py-3 border-t border-[#E2E8F0] flex items-center justify-between text-xs text-[#64748B]">
              <span>
                Page {page} of {totalPages} ({filtered.length} datasets)
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="p-1.5 rounded-lg border border-[#E2E8F0] disabled:opacity-40 hover:bg-[#F1F5F9]"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages}
                  className="p-1.5 rounded-lg border border-[#E2E8F0] disabled:opacity-40 hover:bg-[#F1F5F9]"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Details Modal */}
      {detailModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="ef-card max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-[#0F172A]">{detailModal.dataset_name}</h3>
              <button onClick={() => setDetailModal(null)} className="text-[#64748B] hover:text-[#0F172A]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                <p className="text-xs text-[#64748B]">File Name</p>
                <p className="font-medium text-[#0F172A] truncate mt-0.5">{detailModal.file_name}</p>
              </div>
              <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                <p className="text-xs text-[#64748B]">File Size</p>
                <p className="font-medium text-[#0F172A] mt-0.5">{formatBytes(detailModal.file_size)}</p>
              </div>
              <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                <p className="text-xs text-[#64748B]">Storage URI</p>
                <p className="font-mono text-xs text-[#2563EB] truncate mt-0.5">{detailModal.s3_uri}</p>
              </div>
              <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                <p className="text-xs text-[#64748B]">Validation Status</p>
                <div className="mt-1">
                  <StatusBadge status={detailModal.validation_status} />
                </div>
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                onClick={() => {
                  const target = detailModal;
                  setDetailModal(null);
                  handleDelete(target);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-medium bg-[#FEE2E2] text-[#B91C1C] hover:bg-[#FECACA]"
              >
                <Trash2 className="w-4 h-4" />
                Delete Dataset
              </button>
              <button
                onClick={() =>
                  handleDownload(
                    `/datasets/${detailModal.dataset_id}/report?format=csv`,
                    `eventflow_${detailModal.dataset_name}_report.csv`,
                    'CSV report'
                  )
                }
                className="ef-btn-secondary"
              >
                <FileSpreadsheet className="w-4 h-4" />
                Download Report
              </button>
              <Link
                to={`/analysis?datasetId=${detailModal.dataset_id}`}
                className="ef-btn-primary"
              >
                Open in Analysis
              </Link>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}
