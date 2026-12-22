import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ShoppingBag,
  IndianRupee,
  TrendingUp,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Eye,
  ShoppingCart,
  UploadCloud,
  Server,
  HardDrive,
  Database,
  ShieldCheck,
  Zap,
  FileText,
  Clock,
  ArrowUpRight,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
} from 'recharts';
import { Layout } from '@/components/Layout';
import { Skeleton } from '@/components/Skeleton';
import { StatusBadge } from '@/components/StatusBadge';
import { Tilt3DCard } from '@/components/Tilt3DCard';
import { ParticleWave3D } from '@/components/ParticleWave3D';
import { useAuth } from '@/context/AuthContext';
import { apiRequest } from '@/services/api';
import { AWSServiceStatus } from '@/types';
import { formatDateTime, formatINR, formatNumber, getGreeting } from '@/lib/utils';

const CHART_COLORS = ['#3B82F6', '#8B5CF6', '#22C55E', '#F59E0B', '#EC4899', '#06B6D4'];

interface DashboardSummary {
  total_events_processed: number;
  total_datasets: number;
  total_analyses: number;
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
}

interface DashboardCharts {
  by_category: Array<{ name: string; count: number; orders: number; revenue: number; total_value: number }>;
  by_status: Array<{ name: string; count: number; total_value: number }>;
  order_status_distribution: Array<{ name: string; count: number }>;
  by_hour: Array<{ interval: string; count: number; orders: number; revenue: number }>;
  by_day: Array<{ date: string; count: number; orders: number; revenue: number }>;
  payment_stats: Array<{ name: string; count: number; value: number }>;
  funnel: Array<{ stage: string; count: number }>;
}

interface ActivityItem {
  id: string;
  type: string;
  title: string;
  subtitle: string;
  status: string;
  timestamp: string;
}

export function Dashboard() {
  const { user } = useAuth();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [charts, setCharts] = useState<DashboardCharts | null>(null);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [awsStatus, setAwsStatus] = useState<AWSServiceStatus | null>(null);
  const [timeView, setTimeView] = useState<'hourly' | 'daily'>('hourly');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [sumRes, chartRes, actRes, awsRes] = await Promise.all([
          apiRequest<DashboardSummary>('/dashboard/summary'),
          apiRequest<DashboardCharts>('/dashboard/charts'),
          apiRequest<{ activity: ActivityItem[] }>('/dashboard/activity'),
          apiRequest<AWSServiceStatus>('/aws/status'),
        ]);
        if (!active) return;
        setSummary(sumRes);
        setCharts(chartRes);
        setActivity(actRes.activity);
        setAwsStatus(awsRes);
      } catch (err) {
        console.error(err);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const timeSeries = timeView === 'hourly' ? charts?.by_hour || [] : charts?.by_day || [];
  const xKey = timeView === 'hourly' ? 'interval' : 'date';

  return (
    <Layout title="Store Overview">
      <div className="space-y-6">
        {/* Hero Header */}
        <div className="relative ef-card p-6 overflow-hidden">
          <div className="absolute inset-0 opacity-80">
            <ParticleWave3D density={190} />
          </div>
          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold text-[#0F172A]">
                {getGreeting()}, {user?.full_name?.split(' ')[0] || 'Merchant'}
              </h2>
              <p className="text-sm text-[#64748B] mt-1">
                EventFlow Commerce Analytics — Monitor sales revenue, orders, payments, refunds, and shopping funnels.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Link to="/upload" className="ef-btn-primary">
                <UploadCloud className="w-4 h-4" />
                Upload Event Data
              </Link>
            </div>
          </div>
        </div>

        {/* 8 E-Commerce Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {loading ? (
            Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-32" />)
          ) : (
            <>
              <Tilt3DCard>
                <div className="ef-card p-5 space-y-2.5 h-full">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-[#64748B]">Total Orders</span>
                    <div className="w-9 h-9 rounded-lg bg-[#3B82F6]/15 flex items-center justify-center text-[#2563EB]">
                      <ShoppingBag className="w-5 h-5" />
                    </div>
                  </div>
                  <div className="text-2xl font-bold text-[#0F172A]">
                    {formatNumber(summary?.total_orders)}
                  </div>
                  <p className="text-xs text-[#64748B]">Distinct successful purchased orders</p>
                </div>
              </Tilt3DCard>

              <Tilt3DCard>
                <div className="ef-card p-5 space-y-2.5 h-full">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-[#64748B]">Total Sales Revenue</span>
                    <div className="w-9 h-9 rounded-lg bg-[#22C55E]/15 flex items-center justify-center text-[#16A34A]">
                      <IndianRupee className="w-5 h-5" />
                    </div>
                  </div>
                  <div className="text-2xl font-bold text-[#0F172A]">
                    {formatINR(summary?.total_sales_revenue)}
                  </div>
                  <p className="text-xs text-[#64748B]">
                    Net Revenue: <strong className="text-[#0F172A]">{formatINR(summary?.net_revenue)}</strong>
                  </p>
                </div>
              </Tilt3DCard>

              <Tilt3DCard>
                <div className="ef-card p-5 space-y-2.5 h-full">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-[#64748B]">Average Order Value</span>
                    <div className="w-9 h-9 rounded-lg bg-[#8B5CF6]/15 flex items-center justify-center text-[#8B5CF6]">
                      <TrendingUp className="w-5 h-5" />
                    </div>
                  </div>
                  <div className="text-2xl font-bold text-[#0F172A]">
                    {formatINR(summary?.average_order_value)}
                  </div>
                  <p className="text-xs text-[#64748B]">Revenue / Distinct Orders (INR)</p>
                </div>
              </Tilt3DCard>

              <Tilt3DCard>
                <div className="ef-card p-5 space-y-2.5 h-full">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-[#64748B]">Successful Payments</span>
                    <div className="w-9 h-9 rounded-lg bg-[#22C55E]/15 flex items-center justify-center text-[#16A34A]">
                      <CheckCircle2 className="w-5 h-5" />
                    </div>
                  </div>
                  <div className="text-2xl font-bold text-[#0F172A]">
                    {formatNumber(summary?.successful_payments)}
                  </div>
                  <p className="text-xs text-[#64748B]">Completed payment transactions</p>
                </div>
              </Tilt3DCard>

              <Tilt3DCard>
                <div className="ef-card p-5 space-y-2.5 h-full">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-[#64748B]">Failed Payments</span>
                    <div className="w-9 h-9 rounded-lg bg-[#EF4444]/15 flex items-center justify-center text-[#DC2626]">
                      <XCircle className="w-5 h-5" />
                    </div>
                  </div>
                  <div className="text-2xl font-bold text-[#0F172A]">
                    {formatNumber(summary?.failed_payments)}
                  </div>
                  <p className="text-xs text-[#64748B]">
                    Failed value: {formatINR(summary?.failed_payment_value)}
                  </p>
                </div>
              </Tilt3DCard>

              <Tilt3DCard>
                <div className="ef-card p-5 space-y-2.5 h-full">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-[#64748B]">Total Refunds</span>
                    <div className="w-9 h-9 rounded-lg bg-[#F59E0B]/15 flex items-center justify-center text-[#D97706]">
                      <RotateCcw className="w-5 h-5" />
                    </div>
                  </div>
                  <div className="text-2xl font-bold text-[#0F172A]">
                    {formatNumber(summary?.total_refunds)}
                  </div>
                  <p className="text-xs text-[#64748B]">
                    Refunded: {formatINR(summary?.total_refund_value)}
                  </p>
                </div>
              </Tilt3DCard>

              <Tilt3DCard>
                <div className="ef-card p-5 space-y-2.5 h-full">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-[#64748B]">Products Viewed</span>
                    <div className="w-9 h-9 rounded-lg bg-[#3B82F6]/15 flex items-center justify-center text-[#2563EB]">
                      <Eye className="w-5 h-5" />
                    </div>
                  </div>
                  <div className="text-2xl font-bold text-[#0F172A]">
                    {formatNumber(summary?.products_viewed)}
                  </div>
                  <p className="text-xs text-[#64748B]">Total product_view events</p>
                </div>
              </Tilt3DCard>

              <Tilt3DCard>
                <div className="ef-card p-5 space-y-2.5 h-full">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-[#64748B]">Add to Cart Events</span>
                    <div className="w-9 h-9 rounded-lg bg-[#8B5CF6]/15 flex items-center justify-center text-[#8B5CF6]">
                      <ShoppingCart className="w-5 h-5" />
                    </div>
                  </div>
                  <div className="text-2xl font-bold text-[#0F172A]">
                    {formatNumber(summary?.add_to_cart_events)}
                  </div>
                  <p className="text-xs text-[#64748B]">
                    {summary?.checkout_events || 0} checkout events initiated
                  </p>
                </div>
              </Tilt3DCard>
            </>
          )}
        </div>

        {/* Row 1: Sales Revenue Over Time & Hourly/Daily Order Activity */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="ef-card p-5 flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-semibold text-[#0F172A]">Sales Revenue Over Time (₹)</h3>
                <p className="text-xs text-[#64748B]">Successful INR purchases</p>
              </div>
              <div className="inline-flex rounded-lg bg-[#F8FAFC] p-1 border border-[#E2E8F0]">
                <button
                  onClick={() => setTimeView('hourly')}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                    timeView === 'hourly' ? 'bg-[#3B82F6] text-white' : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  Hourly
                </button>
                <button
                  onClick={() => setTimeView('daily')}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                    timeView === 'daily' ? 'bg-[#3B82F6] text-white' : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  Daily
                </button>
              </div>
            </div>
            <div className="h-72 w-full">
              {timeSeries.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-sm text-[#64748B]">
                  <p>No sales revenue data yet.</p>
                  <Link to="/upload" className="text-[#2563EB] hover:underline mt-1">
                    Upload an e-commerce dataset
                  </Link>
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={timeSeries}>
                    <defs>
                      <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#3B82F6" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey={xKey} stroke="#64748B" fontSize={11} />
                    <YAxis stroke="#64748B" fontSize={11} />
                    <Tooltip formatter={(val: number) => [formatINR(val), 'Revenue']} />
                    <Area
                      type="monotone"
                      dataKey="revenue"
                      name="Revenue (₹)"
                      stroke="#3B82F6"
                      strokeWidth={2.5}
                      fill="url(#revGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          <div className="ef-card p-5 flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-semibold text-[#0F172A]">
                  {timeView === 'hourly' ? 'Hourly' : 'Daily'} Order Activity
                </h3>
                <p className="text-xs text-[#64748B]">Completed orders &amp; total events</p>
              </div>
            </div>
            <div className="h-72 w-full">
              {timeSeries.length === 0 ? (
                <div className="h-full flex items-center justify-center text-sm text-[#64748B]">
                  No order activity data available
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={timeSeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey={xKey} stroke="#64748B" fontSize={11} />
                    <YAxis stroke="#64748B" fontSize={11} />
                    <Tooltip />
                    <Bar dataKey="orders" name="Orders" fill="#8B5CF6" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="count" name="Total Events" fill="#3B82F6" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        </div>

        {/* Row 2: Product Category Distribution, Payment Success vs Failure, Order Status, Shopping Funnel */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="ef-card p-5 flex flex-col">
            <div className="mb-4">
              <h3 className="text-base font-semibold text-[#0F172A]">Product Category Distribution</h3>
              <p className="text-xs text-[#64748B]">Sales revenue &amp; event share by product category</p>
            </div>
            <div className="h-64 w-full">
              {!charts?.by_category?.length ? (
                <div className="h-full flex items-center justify-center text-sm text-[#64748B]">
                  No category data available
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={charts.by_category}
                      dataKey="count"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={55}
                      outerRadius={88}
                      paddingAngle={3}
                    >
                      {charts.by_category.map((_, idx) => (
                        <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>
            {charts?.by_category && charts.by_category.length > 0 && (
              <div className="grid grid-cols-2 gap-2 mt-2">
                {charts.by_category.slice(0, 6).map((cat, idx) => (
                  <div key={cat.name} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 text-[#64748B] truncate">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                      />
                      {cat.name}
                    </span>
                    <span className="font-medium text-[#0F172A]">{formatINR(cat.revenue)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="ef-card p-5">
            <div className="mb-4">
              <h3 className="text-base font-semibold text-[#0F172A]">Customer Shopping Funnel</h3>
              <p className="text-xs text-[#64748B]">Product View → Add to Cart → Checkout → Purchase</p>
            </div>
            <div className="h-72 w-full">
              {!charts?.funnel?.some((f) => f.count > 0) ? (
                <div className="h-full flex items-center justify-center text-sm text-[#64748B]">
                  No funnel events recorded yet
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={charts.funnel} layout="vertical" margin={{ left: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis type="number" stroke="#64748B" fontSize={12} />
                    <YAxis dataKey="stage" type="category" stroke="#64748B" fontSize={12} width={100} />
                    <Tooltip />
                    <Bar dataKey="count" name="Events" radius={[0, 6, 6, 0]}>
                      {charts.funnel.map((_, idx) => (
                        <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          <div className="ef-card p-5">
            <div className="mb-4">
              <h3 className="text-base font-semibold text-[#0F172A]">Payment Success vs Failure</h3>
              <p className="text-xs text-[#64748B]">Transaction outcomes from payment events</p>
            </div>
            <div className="h-64 w-full">
              {!charts?.payment_stats?.some((p) => p.count > 0) ? (
                <div className="h-full flex items-center justify-center text-sm text-[#64748B]">
                  No payment events available
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={charts.payment_stats}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="name" stroke="#64748B" fontSize={12} />
                    <YAxis stroke="#64748B" fontSize={12} />
                    <Tooltip />
                    <Bar dataKey="count" name="Payments" radius={[6, 6, 0, 0]}>
                      {charts.payment_stats.map((entry, idx) => (
                        <Cell key={idx} fill={entry.name === 'Success' ? '#22C55E' : '#EF4444'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          <div className="ef-card p-5">
            <div className="mb-4">
              <h3 className="text-base font-semibold text-[#0F172A]">Order Status Distribution</h3>
              <p className="text-xs text-[#64748B]">Purchased, Shipped, Delivered, Refunded &amp; Pending</p>
            </div>
            <div className="h-64 w-full">
              {!charts?.order_status_distribution?.length ? (
                <div className="h-full flex items-center justify-center text-sm text-[#64748B]">
                  No order lifecycle events available
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={charts.order_status_distribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="name" stroke="#64748B" fontSize={11} />
                    <YAxis stroke="#64748B" fontSize={11} />
                    <Tooltip />
                    <Bar dataKey="count" name="Orders" radius={[6, 6, 0, 0]}>
                      {charts.order_status_distribution.map((_, idx) => (
                        <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        </div>

        {/* Row 3: Recent Processing Activity & AWS Pipeline Status */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="ef-card p-5 flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-semibold text-[#0F172A]">Recent Processing Activity</h3>
                <p className="text-xs text-[#64748B]">Latest e-commerce dataset uploads &amp; runs</p>
              </div>
              <Link to="/history" className="text-xs text-[#2563EB] hover:underline flex items-center gap-1">
                View all <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto max-h-72">
              {activity.length === 0 ? (
                <div className="h-40 flex items-center justify-center text-sm text-[#64748B]">
                  No recent activity recorded.
                </div>
              ) : (
                activity.map((item) => (
                  <div
                    key={item.id + item.timestamp}
                    className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#0F172A] truncate">{item.title}</p>
                      <p className="text-xs text-[#64748B] mt-0.5 truncate">{item.subtitle}</p>
                      <p className="text-[11px] text-[#64748B] mt-1 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {formatDateTime(item.timestamp)}
                      </p>
                    </div>
                    <StatusBadge status={item.status} />
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="ef-card p-5 flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-semibold text-[#0F172A]">AWS Pipeline Status</h3>
                <p className="text-xs text-[#64748B]">
                  {awsStatus?.mode_label || 'Checking connections...'}
                </p>
              </div>
              <Link to="/aws-services" className="text-xs text-[#2563EB] hover:underline flex items-center gap-1">
                Details <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                { label: 'Amazon S3', sub: awsStatus?.s3.bucket_name, status: awsStatus?.s3.status || 'Checking', icon: HardDrive },
                { label: 'AWS Lambda', sub: awsStatus?.lambda?.function_name, status: awsStatus?.lambda?.status || 'Checking', icon: Zap },
                { label: 'Amazon DynamoDB', sub: awsStatus?.dynamodb.table_name, status: awsStatus?.dynamodb.status || 'Checking', icon: Database },
                { label: 'AWS IAM', sub: awsStatus?.iam.role_name, status: awsStatus?.iam.status || 'Checking', icon: ShieldCheck },
                { label: 'CloudWatch Logs', sub: awsStatus?.cloudwatch?.log_group, status: awsStatus?.cloudwatch?.status || 'Checking', icon: FileText },
                { label: 'Amazon EC2', sub: awsStatus?.ec2.instance_id, status: awsStatus?.ec2.status || 'Checking', icon: Server },
              ].map((svc) => {
                const Icon = svc.icon;
                return (
                  <div
                    key={svc.label}
                    className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-[#F1F5F9] flex items-center justify-center text-[#64748B] shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-[#0F172A]">{svc.label}</p>
                        <p className="text-[11px] text-[#64748B] truncate">{svc.sub || '—'}</p>
                      </div>
                    </div>
                    <StatusBadge status={svc.status} />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}
