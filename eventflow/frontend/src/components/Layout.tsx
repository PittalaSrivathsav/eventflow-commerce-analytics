import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  UploadCloud,
  BarChart3,
  History,
  FileSpreadsheet,
  Cloud,
  Settings,
  HelpCircle,
  LogOut,
  Search,
  Sun,
  Moon,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  ChevronDown,
  User as UserIcon,
  UserPlus,
  ArrowLeftRight,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { Logo } from '@/components/Logo';
import { cn } from '@/lib/utils';

const NAV_ITEMS = [
  { label: 'Store Overview', path: '/dashboard', icon: LayoutDashboard },
  { label: 'Upload Event Data', path: '/upload', icon: UploadCloud },
  { label: 'Commerce Analytics', path: '/analysis', icon: BarChart3 },
  { label: 'Order & Event History', path: '/history', icon: History },
  { label: 'Sales Reports', path: '/reports', icon: FileSpreadsheet },
  { label: 'AWS Pipeline', path: '/aws-services', icon: Cloud },
  { label: 'Settings', path: '/settings', icon: Settings },
];

const ADMIN_NAV_ITEMS = [
  { label: 'Admin Console', path: '/admin', icon: ShieldAlert },
  { label: 'AWS Pipeline', path: '/aws-services', icon: Cloud },
  { label: 'Settings', path: '/settings', icon: Settings },
];

export function Layout({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const { user, savedAccounts, switchAccount, logout } = useAuth();
  const isAdmin = Boolean(user?.is_admin || user?.role?.toLowerCase() === 'admin');
  const navItems = isAdmin ? ADMIN_NAV_ITEMS : NAV_ITEMS;
  const homePath = isAdmin ? '/admin' : '/dashboard';
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    navigate(`/history?q=${encodeURIComponent(searchQuery.trim())}`);
    setSearchQuery('');
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#0F172A]">
      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/30 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Left Sidebar (Fixed) */}
      <aside
        className={cn(
          'fixed top-0 left-0 z-50 h-screen bg-[#F8FAFC] border-r border-[#E2E8F0] flex flex-col transition-all duration-200',
          collapsed ? 'w-[72px]' : 'w-64',
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        )}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-[#E2E8F0] bg-white">
          <Link to={homePath} className="flex items-center">
            <Logo collapsed={collapsed} />
          </Link>
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="hidden lg:flex p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
          <button
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.path;
            return (
              <Link
                key={item.path}
                to={item.path}
                onClick={() => setMobileOpen(false)}
                title={collapsed ? item.label : undefined}
                className={cn(
                  'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors',
                  active
                    ? 'bg-white text-[#2563EB] border border-[#E2E8F0] shadow-sm shadow-blue-500/10'
                    : 'text-[#64748B] hover:text-[#0F172A] hover:bg-white/80 hover:shadow-[0_0_16px_rgba(59,130,246,0.16)] border border-transparent hover:border-[#3B82F6]/25'
                )}
              >
                <Icon className="w-4.5 h-4.5 shrink-0" />
                {!collapsed && <span>{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[#E2E8F0] space-y-1">
          <button
            onClick={() => setHelpOpen(true)}
            title={collapsed ? 'Help & Support' : undefined}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-[#64748B] hover:text-[#0F172A] hover:bg-white transition-colors"
          >
            <HelpCircle className="w-4.5 h-4.5 shrink-0" />
            {!collapsed && <span>Help &amp; Support</span>}
          </button>
          <button
            onClick={handleLogout}
            title={collapsed ? 'Logout' : undefined}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-[#64748B] hover:text-[#DC2626] hover:bg-[#FEE2E2]/60 transition-colors"
          >
            <LogOut className="w-4.5 h-4.5 shrink-0" />
            {!collapsed && <span>Logout</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div
        className={cn(
          'min-h-screen flex flex-col min-w-0 bg-[#FFFFFF] transition-all duration-200',
          collapsed ? 'lg:pl-[72px]' : 'lg:pl-64'
        )}
      >
        {/* Top Navigation */}
        <header className="h-16 bg-white/90 backdrop-blur border-b border-[#E2E8F0] px-4 lg:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-[#64748B]">
                <Link to={homePath} className="hover:text-[#0F172A] transition-colors">
                  EventFlow
                </Link>
                <span>/</span>
                <span className="text-[#2563EB] font-medium truncate">{title}</span>
              </div>
              <h1 className="text-base font-semibold text-[#0F172A] truncate">{title}</h1>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {!isAdmin && (
              <form onSubmit={handleSearch} className="hidden md:flex relative w-64">
                <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search datasets..."
                  className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-full pl-9 pr-3 py-1.5 text-sm text-[#0F172A] placeholder-[#94A3B8] focus:outline-none focus:border-[#3B82F6]"
                />
              </form>
            )}

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              title={theme === 'dark' ? 'Switch to light theme' : 'Switch to black theme'}
              aria-label="Toggle theme"
              className="p-2 rounded-full text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4.5 h-4.5 text-[#FBBF24]" /> : <Moon className="w-4.5 h-4.5" />}
            </button>

            {/* User Profile Dropdown */}
            <div className="relative">
              <button
                onClick={() => setProfileOpen(!profileOpen)}
                className="flex items-center gap-2.5 pl-2 pr-3 py-1.5 rounded-full hover:bg-[#F1F5F9] transition-colors"
              >
                <div className="w-8 h-8 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] flex items-center justify-center text-[#2563EB] font-semibold text-sm">
                  {user?.full_name?.charAt(0).toUpperCase() || 'U'}
                </div>
                <div className="hidden sm:block text-left">
                  <p className="text-sm font-medium text-[#0F172A] leading-none">
                    {user?.full_name || 'User'}
                  </p>
                  <p className="text-[11px] text-[#64748B] mt-0.5">{user?.role || 'Analyst'}</p>
                </div>
                <ChevronDown className="w-4 h-4 text-[#64748B]" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-64 ef-card p-1.5 shadow-xl z-50">
                  <div className="px-3 py-2 border-b border-[#E2E8F0] mb-1">
                    <p className="text-sm font-medium text-[#0F172A] truncate">{user?.full_name}</p>
                    <p className="text-xs text-[#64748B] truncate">{user?.email}</p>
                  </div>

                  {savedAccounts.filter((a) => a.user.user_id !== user?.user_id).length > 0 && (
                    <div className="py-1 border-b border-[#E2E8F0] mb-1">
                      <p className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#64748B] flex items-center gap-1">
                        <ArrowLeftRight className="w-3 h-3" />
                        Switch Account
                      </p>
                      {savedAccounts
                        .filter((a) => a.user.user_id !== user?.user_id)
                        .map((acc) => (
                          <button
                            key={acc.user.user_id}
                            onClick={() => {
                              setProfileOpen(false);
                              switchAccount(acc.user.user_id);
                            }}
                            className="w-full flex items-center gap-2.5 px-3 py-1.5 text-left hover:bg-[#F1F5F9] rounded-xl transition-colors"
                          >
                            <div className="w-6 h-6 rounded-full bg-[#3B82F6]/15 text-[#2563EB] flex items-center justify-center text-xs font-semibold shrink-0">
                              {acc.user.full_name?.charAt(0).toUpperCase() || 'U'}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-medium text-[#0F172A] truncate">{acc.user.full_name}</p>
                              <p className="text-[11px] text-[#64748B] truncate">{acc.user.email}</p>
                            </div>
                          </button>
                        ))}
                    </div>
                  )}

                  <button
                    onClick={() => {
                      setProfileOpen(false);
                      navigate('/login');
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm text-[#2563EB] hover:bg-[#F1F5F9] rounded-xl"
                  >
                    <UserPlus className="w-4 h-4" />
                    Switch / Add Account
                  </button>
                  <Link
                    to="/settings"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2 px-3 py-2 text-sm text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] rounded-xl"
                  >
                    <UserIcon className="w-4 h-4" />
                    Profile &amp; Settings
                  </Link>
                  <button
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm text-[#DC2626] hover:bg-[#FEE2E2]/60 rounded-xl"
                  >
                    <LogOut className="w-4 h-4" />
                    Logout
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">{children}</main>
      </div>

      {/* Help & Support Modal */}
      {helpOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="ef-card max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-[#0F172A]">EventFlow Help &amp; Architecture</h2>
              <button
                onClick={() => setHelpOpen(false)}
                className="text-[#64748B] hover:text-[#0F172A]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3 text-sm text-[#475569]">
              <p>
                <strong className="text-[#0F172A]">1. Dataset Format:</strong> Upload CSV or JSON files containing{' '}
                <code className="text-[#2563EB]">event_id</code>, <code className="text-[#2563EB]">event_type</code>,{' '}
                <code className="text-[#2563EB]">timestamp</code>, <code className="text-[#2563EB]">status</code>, and{' '}
                <code className="text-[#2563EB]">value</code>.
              </p>
              <p>
                <strong className="text-[#0F172A]">2. AWS Pipeline:</strong> Datasets are stored in Amazon S3 (or local S3 mirror in dev mode), processed via Python &amp; Pandas on EC2, and aggregated results are saved in Amazon DynamoDB.
              </p>
              <p>
                <strong className="text-[#0F172A]">3. Sample Dataset:</strong> You can download a 120-record sample JSON dataset directly from the Upload Dataset page.
              </p>
            </div>
            <div className="flex justify-end pt-2">
              <button onClick={() => setHelpOpen(false)} className="ef-btn-primary">
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
