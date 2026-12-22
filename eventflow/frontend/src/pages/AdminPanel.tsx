import { useEffect, useMemo, useState } from 'react';
import {
  Users,
  Activity,
  IndianRupee,
  ShieldAlert,
  Search,
  Trash2,
  UserCheck,
  UserX,
  RefreshCw,
  X,
  Clock,
  LogIn,
  LogOut,
  Eye,
} from 'lucide-react';
import { Layout } from '@/components/Layout';
import { StatusBadge } from '@/components/StatusBadge';
import { Skeleton } from '@/components/Skeleton';
import { Tilt3DCard } from '@/components/Tilt3DCard';
import { ParticleWave3D } from '@/components/ParticleWave3D';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { apiRequest } from '@/services/api';
import { formatDateTime, formatINR, formatNumber } from '@/lib/utils';

interface AdminOverview {
  total_users: number;
  active_users: number;
  suspended_users: number;
  total_orders: number;
  total_sales_revenue: number;
  total_activity_logs: number;
}

interface AdminUser {
  user_id: string;
  full_name: string;
  email: string;
  role: string;
  is_admin: boolean;
  is_disabled: boolean;
  auth_provider: string;
  organization: string;
  orders_count: number;
  revenue: number;
  last_active: string;
  created_at: string;
}

interface ActivityLog {
  log_id: string;
  user_id: string;
  email: string;
  full_name: string;
  action: string;
  details: string;
  status: string;
  timestamp: string;
}

interface UserDetailsResponse {
  user: {
    user_id: string;
    full_name: string;
    email: string;
    role: string;
    is_admin: boolean;
    is_disabled: boolean;
    auth_provider: string;
    organization: string;
    has_password: boolean;
    created_at: string;
    updated_at: string;
  };
  session_summary: {
    total_logins: number;
    total_logouts: number;
    last_login_at: string | null;
    last_logout_at: string | null;
    last_active_at: string | null;
    total_actions: number;
    orders_count: number;
    revenue: number;
    analyses_count: number;
  };
  logs: ActivityLog[];
}

export function AdminPanel() {
  const { user: currentUser } = useAuth();
  const { addToast } = useToast();

  const [tab, setTab] = useState<'users' | 'activity'>('users');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedUserDetails, setSelectedUserDetails] = useState<UserDetailsResponse | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);

  const openUserDetails = async (u: AdminUser) => {
    setLoadingDetails(true);
    try {
      const res = await apiRequest<UserDetailsResponse>(`/admin/users/${u.user_id}/details`);
      setSelectedUserDetails(res);
    } catch (err: any) {
      addToast(err.message || 'Failed to load user details', 'error');
    } finally {
      setLoadingDetails(false);
    }
  };

  const loadAll = async () => {
    setLoading(true);
    try {
      const [ov, us, lg] = await Promise.all([
        apiRequest<AdminOverview>('/admin/overview'),
        apiRequest<{ users: AdminUser[] }>('/admin/users'),
        apiRequest<{ logs: ActivityLog[] }>('/admin/activity'),
      ]);
      setOverview(ov);
      setUsers(us.users);
      setLogs(lg.logs);
    } catch (err: any) {
      addToast(err.message || 'Failed to load admin console', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleRoleChange = async (u: AdminUser, newRole: string) => {
    try {
      await apiRequest(`/admin/users/${u.user_id}`, {
        method: 'PUT',
        body: JSON.stringify({ role: newRole }),
      });
      addToast(`Updated ${u.email} role to ${newRole}.`, 'success');
      loadAll();
    } catch (err: any) {
      addToast(err.message || 'Failed to update role', 'error');
    }
  };

  const handleToggleSuspend = async (u: AdminUser) => {
    const nextDisabled = !u.is_disabled;
    try {
      await apiRequest(`/admin/users/${u.user_id}`, {
        method: 'PUT',
        body: JSON.stringify({ is_disabled: nextDisabled }),
      });
      addToast(nextDisabled ? `Suspended ${u.email}.` : `Activated ${u.email}.`, 'success');
      loadAll();
    } catch (err: any) {
      addToast(err.message || 'Failed to update user status', 'error');
    }
  };

  const handleDeleteUser = async (u: AdminUser) => {
    if (!window.confirm(`Permanently delete user ${u.email} and all their datasets?`)) return;
    try {
      await apiRequest(`/admin/users/${u.user_id}`, { method: 'DELETE' });
      addToast(`Deleted user ${u.email}.`, 'success');
      loadAll();
    } catch (err: any) {
      addToast(err.message || 'Failed to delete user', 'error');
    }
  };

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.full_name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q)
    );
  }, [users, search]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter(
      (l) =>
        l.email.toLowerCase().includes(q) ||
        l.full_name.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q) ||
        l.details.toLowerCase().includes(q)
    );
  }, [logs, search]);

  return (
    <Layout title="Admin Console">
      <div className="relative min-h-[calc(100vh-7rem)]">
        {/* Cursor-controlled 3D Particle Background */}
        <div className="fixed inset-0 lg:left-64 pointer-events-none opacity-45 z-0">
          <ParticleWave3D density={180} />
        </div>

        <div className="relative z-10 space-y-6">
          <div className="relative ef-card p-6 overflow-hidden">
            <div className="relative z-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-[#0F172A] flex items-center gap-2">
                  <ShieldAlert className="w-5 h-5 text-[#2563EB]" />
                  Platform Administration &amp; User Monitoring
                </h2>
                <p className="text-sm text-[#64748B] mt-1">
                  Manage user accounts, roles, suspensions, and live user activity logs.
                </p>
              </div>
              <button onClick={loadAll} disabled={loading} className="ef-btn-secondary">
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                Refresh Data
              </button>
            </div>
          </div>

        {/* Platform KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {loading && !overview ? (
            Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-28" />)
          ) : (
            <>
              <Tilt3DCard>
                <div className="ef-card p-5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-[#64748B]">Total Users</span>
                    <Users className="w-5 h-5 text-[#2563EB]" />
                  </div>
                  <div className="text-2xl font-bold text-[#0F172A]">{overview?.total_users || 0}</div>
                  <p className="text-xs text-[#64748B]">
                    {overview?.active_users || 0} active • {overview?.suspended_users || 0} suspended
                  </p>
                </div>
              </Tilt3DCard>

              <Tilt3DCard>
                <div className="ef-card p-5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-[#64748B]">Platform Revenue</span>
                    <IndianRupee className="w-5 h-5 text-[#16A34A]" />
                  </div>
                  <div className="text-2xl font-bold text-[#0F172A]">
                    {formatINR(overview?.total_sales_revenue)}
                  </div>
                  <p className="text-xs text-[#64748B]">
                    {formatNumber(overview?.total_orders)} orders across all accounts
                  </p>
                </div>
              </Tilt3DCard>

              <Tilt3DCard>
                <div className="ef-card p-5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-[#64748B]">Monitored Actions</span>
                    <Activity className="w-5 h-5 text-[#D97706]" />
                  </div>
                  <div className="text-2xl font-bold text-[#0F172A]">{overview?.total_activity_logs || 0}</div>
                  <p className="text-xs text-[#64748B]">Live audit events recorded</p>
                </div>
              </Tilt3DCard>
            </>
          )}
        </div>

        {/* Tabs & Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex rounded-xl bg-[#F8FAFC] p-1 border border-[#E2E8F0]">
            {[
              { id: 'users', label: `Users (${users.length})` },
              { id: 'activity', label: `Live Activity (${logs.length})` },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id as typeof tab)}
                className={`px-4 py-2 rounded-lg text-xs font-medium transition-colors ${
                  tab === t.id
                    ? 'bg-white text-[#2563EB] shadow-sm border border-[#E2E8F0]'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by user, email, or action..."
              className="ef-input pl-10"
            />
          </div>
        </div>

        {/* Tab 1: Users Management */}
        {tab === 'users' && (
          <div className="ef-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F8FAFC] text-xs uppercase text-[#64748B] border-b border-[#E2E8F0]">
                  <tr>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Auth</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3 text-right">Orders</th>
                    <th className="px-4 py-3 text-right">Revenue (₹)</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Last Active</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {filteredUsers.map((u) => {
                    const isSelf = u.user_id === currentUser?.user_id;
                    return (
                      <tr
                        key={u.user_id}
                        onClick={() => openUserDetails(u)}
                        className="hover:bg-[#F8FAFC] cursor-pointer"
                      >
                        <td className="px-4 py-3">
                          <p className="font-medium text-[#2563EB] hover:underline">{u.full_name}</p>
                          <p className="text-xs text-[#64748B]">{u.email}</p>
                        </td>
                        <td className="px-4 py-3 text-xs uppercase font-mono text-[#64748B]">
                          {u.auth_provider}
                        </td>
                        <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                          <select
                            value={u.is_admin ? 'Admin' : u.role}
                            disabled={isSelf}
                            onChange={(e) => handleRoleChange(u, e.target.value)}
                            className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2 py-1 text-xs text-[#0F172A] disabled:opacity-60"
                          >
                            <option value="Admin">Admin</option>
                            <option value="Analyst">Analyst</option>
                            <option value="Viewer">Viewer</option>
                          </select>
                        </td>
                        <td className="px-4 py-3 text-right font-mono">{u.orders_count}</td>
                        <td className="px-4 py-3 text-right font-mono text-[#2563EB]">
                          {formatINR(u.revenue)}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={u.is_disabled ? 'Disconnected' : 'Active'} />
                        </td>
                        <td className="px-4 py-3 text-xs text-[#64748B]">
                          {formatDateTime(u.last_active)}
                        </td>
                        <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => openUserDetails(u)}
                              title="View full user data & sessions"
                              className="p-1.5 rounded-lg text-[#2563EB] hover:bg-[#EFF6FF]"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              disabled={isSelf}
                              onClick={() => handleToggleSuspend(u)}
                              title={u.is_disabled ? 'Activate user' : 'Suspend user'}
                              className="p-1.5 rounded-lg text-[#64748B] hover:text-[#D97706] hover:bg-[#FEF3C7] disabled:opacity-30"
                            >
                              {u.is_disabled ? (
                                <UserCheck className="w-4 h-4 text-[#16A34A]" />
                              ) : (
                                <UserX className="w-4 h-4" />
                              )}
                            </button>
                            <button
                              disabled={isSelf}
                              onClick={() => handleDeleteUser(u)}
                              title="Delete user"
                              className="p-1.5 rounded-lg text-[#64748B] hover:text-[#DC2626] hover:bg-[#FEE2E2] disabled:opacity-30"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 2: Live User Activity Monitor */}
        {tab === 'activity' && (
          <div className="ef-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F8FAFC] text-xs uppercase text-[#64748B] border-b border-[#E2E8F0]">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Details</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {filteredLogs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-10 text-center text-[#64748B]">
                        No activity logs recorded yet.
                      </td>
                    </tr>
                  ) : (
                    filteredLogs.map((l) => (
                      <tr key={l.log_id} className="hover:bg-[#F8FAFC]">
                        <td className="px-4 py-2.5 text-xs text-[#64748B] whitespace-nowrap">
                          {formatDateTime(l.timestamp)}
                        </td>
                        <td className="px-4 py-2.5">
                          <p className="font-medium text-[#0F172A] text-xs">{l.full_name}</p>
                          <p className="text-[11px] text-[#64748B]">{l.email}</p>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs text-[#2563EB]">{l.action}</td>
                        <td className="px-4 py-2.5 text-xs text-[#0F172A]">{l.details}</td>
                        <td className="px-4 py-2.5">
                          <StatusBadge status={l.status} />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
        </div>
      </div>

      {/* User Full Details & Session History Modal */}
      {(selectedUserDetails || loadingDetails) && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="ef-card max-w-3xl w-full max-h-[88vh] flex flex-col overflow-hidden">
            {loadingDetails && !selectedUserDetails ? (
              <div className="p-8 text-center text-sm text-[#64748B]">Loading user session history...</div>
            ) : selectedUserDetails ? (
              <>
                <div className="p-5 border-b border-[#E2E8F0] flex items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h3 className="text-lg font-bold text-[#0F172A]">
                        {selectedUserDetails.user.full_name}
                      </h3>
                      <StatusBadge
                        status={selectedUserDetails.user.is_disabled ? 'Disconnected' : 'Active'}
                      />
                    </div>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      {selectedUserDetails.user.email} • Role: {selectedUserDetails.user.role} • Auth:{' '}
                      {selectedUserDetails.user.auth_provider.toUpperCase()} • Joined:{' '}
                      {formatDateTime(selectedUserDetails.user.created_at)}
                    </p>
                  </div>
                  <button
                    onClick={() => setSelectedUserDetails(null)}
                    className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9]"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="p-5 space-y-5 overflow-y-auto">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                      <p className="text-[11px] text-[#64748B] flex items-center gap-1">
                        <LogIn className="w-3.5 h-3.5 text-[#16A34A]" />
                        Last Login Time
                      </p>
                      <p className="text-xs font-semibold text-[#0F172A] mt-1">
                        {formatDateTime(selectedUserDetails.session_summary.last_login_at)}
                      </p>
                      <p className="text-[11px] text-[#64748B] mt-0.5">
                        Total logins: {selectedUserDetails.session_summary.total_logins}
                      </p>
                    </div>

                    <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                      <p className="text-[11px] text-[#64748B] flex items-center gap-1">
                        <LogOut className="w-3.5 h-3.5 text-[#DC2626]" />
                        Last Logout Time
                      </p>
                      <p className="text-xs font-semibold text-[#0F172A] mt-1">
                        {formatDateTime(selectedUserDetails.session_summary.last_logout_at)}
                      </p>
                      <p className="text-[11px] text-[#64748B] mt-0.5">
                        Total logouts: {selectedUserDetails.session_summary.total_logouts}
                      </p>
                    </div>

                    <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                      <p className="text-[11px] text-[#64748B] flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-[#2563EB]" />
                        Last Active
                      </p>
                      <p className="text-xs font-semibold text-[#0F172A] mt-1">
                        {formatDateTime(selectedUserDetails.session_summary.last_active_at)}
                      </p>
                      <p className="text-[11px] text-[#64748B] mt-0.5">
                        {selectedUserDetails.session_summary.total_actions} total actions
                      </p>
                    </div>

                    <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                      <p className="text-[11px] text-[#64748B]">Commerce Totals</p>
                      <p className="text-xs font-semibold text-[#2563EB] mt-1">
                        {formatINR(selectedUserDetails.session_summary.revenue)}
                      </p>
                      <p className="text-[11px] text-[#64748B] mt-0.5">
                        {selectedUserDetails.session_summary.orders_count} orders •{' '}
                        {selectedUserDetails.session_summary.analyses_count} runs
                      </p>
                    </div>
                  </div>

                  <div>
                    <h4 className="text-sm font-semibold text-[#0F172A] mb-2.5">
                      Complete Session &amp; Activity Timeline
                    </h4>
                    <div className="border border-[#E2E8F0] rounded-xl overflow-hidden">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#F8FAFC] uppercase text-[#64748B] border-b border-[#E2E8F0]">
                          <tr>
                            <th className="px-3 py-2.5">Timestamp</th>
                            <th className="px-3 py-2.5">Action</th>
                            <th className="px-3 py-2.5">Details</th>
                            <th className="px-3 py-2.5">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E2E8F0]">
                          {selectedUserDetails.logs.length === 0 ? (
                            <tr>
                              <td colSpan={4} className="px-3 py-6 text-center text-[#64748B]">
                                No activity recorded for this user yet.
                              </td>
                            </tr>
                          ) : (
                            selectedUserDetails.logs.map((log) => (
                              <tr key={log.log_id} className="hover:bg-[#F8FAFC]">
                                <td className="px-3 py-2 text-[#64748B] whitespace-nowrap">
                                  {formatDateTime(log.timestamp)}
                                </td>
                                <td className="px-3 py-2 font-mono text-[#2563EB]">{log.action}</td>
                                <td className="px-3 py-2 text-[#0F172A]">{log.details}</td>
                                <td className="px-3 py-2">
                                  <StatusBadge status={log.status} />
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}
    </Layout>
  );
}
