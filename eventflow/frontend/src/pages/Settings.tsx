import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { User, Sliders, Shield, Cloud, Loader2, LogOut } from 'lucide-react';
import { Layout } from '@/components/Layout';
import { StatusBadge } from '@/components/StatusBadge';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { apiRequest } from '@/services/api';

export function Settings() {
  const { user, refreshUser, logout } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState(user?.full_name || '');
  const [role, setRole] = useState(user?.role || 'Analyst');
  const [organization, setOrganization] = useState(user?.organization || 'EventFlow Cloud');
  const [savingProfile, setSavingProfile] = useState(false);

  const [dateFormat, setDateFormat] = useState(user?.preferences?.date_format || 'YYYY-MM-DD');
  const [timeFormat, setTimeFormat] = useState<'24h' | '12h'>(user?.preferences?.time_format || '24h');
  const [defaultGrouping, setDefaultGrouping] = useState(user?.preferences?.default_grouping || 'category');
  const [savingPrefs, setSavingPrefs] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const [awsInfo, setAwsInfo] = useState<{
    aws_region: string;
    s3_bucket: string;
    dynamodb_table: string;
    storage_mode: string;
  } | null>(null);

  useEffect(() => {
    apiRequest<{ aws_config: typeof awsInfo }>('/settings/profile')
      .then((res) => setAwsInfo(res.aws_config))
      .catch(() => {});
  }, []);

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await apiRequest('/settings/profile', {
        method: 'PUT',
        body: JSON.stringify({ full_name: fullName, role, organization }),
      });
      await refreshUser();
      addToast('Profile updated successfully.', 'success');
    } catch (err: any) {
      addToast(err.message || 'Failed to update profile', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePrefsSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPrefs(true);
    try {
      await apiRequest('/settings/preferences', {
        method: 'PUT',
        body: JSON.stringify({
          theme: 'dark',
          date_format: dateFormat,
          time_format: timeFormat,
          default_grouping: defaultGrouping,
        }),
      });
      await refreshUser();
      addToast('Application preferences saved.', 'success');
    } catch (err: any) {
      addToast(err.message || 'Failed to save preferences', 'error');
    } finally {
      setSavingPrefs(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      addToast('New password must be at least 6 characters.', 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      addToast('New passwords do not match.', 'error');
      return;
    }
    setSavingPassword(true);
    try {
      await apiRequest('/settings/password', {
        method: 'PUT',
        body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
      });
      await refreshUser();
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      addToast('Password saved! You can now log in with email and password.', 'success');
    } catch (err: any) {
      addToast(err.message || 'Failed to change password', 'error');
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <Layout title="Settings">
      <div className="space-y-6 max-w-4xl mx-auto">
        {/* Profile Settings */}
        <form onSubmit={handleProfileSave} className="ef-card p-6 space-y-4">
          <div className="flex items-center gap-2.5 border-b border-[#E2E8F0] pb-3">
            <User className="w-5 h-5 text-[#2563EB]" />
            <h3 className="text-base font-semibold text-[#0F172A]">Profile Settings</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#64748B]">Full Name</label>
              <input value={fullName} onChange={(e) => setFullName(e.target.value)} className="ef-input" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#64748B]">Email Address</label>
              <input value={user?.email || ''} disabled className="ef-input opacity-60 cursor-not-allowed" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#64748B]">Role</label>
              <input value={role} onChange={(e) => setRole(e.target.value)} className="ef-input" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#64748B]">Organization</label>
              <input value={organization} onChange={(e) => setOrganization(e.target.value)} className="ef-input" />
            </div>
          </div>
          <div className="flex justify-end">
            <button type="submit" disabled={savingProfile} className="ef-btn-primary">
              {savingProfile && <Loader2 className="w-4 h-4 animate-spin" />}
              Update Profile
            </button>
          </div>
        </form>

        {/* Application Preferences */}
        <form onSubmit={handlePrefsSave} className="ef-card p-6 space-y-4">
          <div className="flex items-center gap-2.5 border-b border-[#E2E8F0] pb-3">
            <Sliders className="w-5 h-5 text-[#8B5CF6]" />
            <h3 className="text-base font-semibold text-[#0F172A]">Application Preferences</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#64748B]">Date Format</label>
              <select value={dateFormat} onChange={(e) => setDateFormat(e.target.value)} className="ef-input">
                <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                <option value="DD/MM/YYYY">DD/MM/YYYY</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#64748B]">Time Format</label>
              <select
                value={timeFormat}
                onChange={(e) => setTimeFormat(e.target.value as '24h' | '12h')}
                className="ef-input"
              >
                <option value="24h">24-hour (14:00)</option>
                <option value="12h">12-hour (2:00 PM)</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#64748B]">Default Grouping</label>
              <select
                value={defaultGrouping}
                onChange={(e) => setDefaultGrouping(e.target.value)}
                className="ef-input"
              >
                <option value="category">Category</option>
                <option value="status">Status</option>
                <option value="hour">Hourly</option>
                <option value="day">Daily</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end">
            <button type="submit" disabled={savingPrefs} className="ef-btn-primary">
              {savingPrefs && <Loader2 className="w-4 h-4 animate-spin" />}
              Save Preferences
            </button>
          </div>
        </form>

        {/* Security */}
        <form onSubmit={handlePasswordChange} className="ef-card p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
            <div className="flex items-center gap-2.5">
              <Shield className="w-5 h-5 text-[#16A34A]" />
              <h3 className="text-base font-semibold text-[#0F172A]">Security</h3>
            </div>
            <button
              type="button"
              onClick={() => {
                logout();
                navigate('/login');
              }}
              className="inline-flex items-center gap-1.5 text-xs text-[#DC2626] hover:underline"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out of session
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {user?.has_password !== false && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#64748B]">Current Password</label>
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="ef-input"
                />
              </div>
            )}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#64748B]">
                {user?.has_password === false ? 'Set Password (for Email Login)' : 'New Password'}
              </label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="ef-input"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#64748B]">Confirm New Password</label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="ef-input"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button type="submit" disabled={savingPassword} className="ef-btn-primary">
              {savingPassword && <Loader2 className="w-4 h-4 animate-spin" />}
              Change Password
            </button>
          </div>
        </form>

        {/* AWS Configuration Summary */}
        <div className="ef-card p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
            <div className="flex items-center gap-2.5">
              <Cloud className="w-5 h-5 text-[#F59E0B]" />
              <h3 className="text-base font-semibold text-[#0F172A]">AWS Configuration</h3>
            </div>
            <StatusBadge
              status={awsInfo?.storage_mode === 'aws' ? 'Connected' : 'Local-dev'}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
            <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
              <p className="text-xs text-[#64748B]">AWS Region</p>
              <p className="font-mono text-[#0F172A] mt-0.5">{awsInfo?.aws_region || 'ap-south-1'}</p>
            </div>
            <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
              <p className="text-xs text-[#64748B]">S3 Bucket</p>
              <p className="font-mono text-[#0F172A] mt-0.5 truncate">{awsInfo?.s3_bucket || '—'}</p>
            </div>
            <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
              <p className="text-xs text-[#64748B]">DynamoDB Table</p>
              <p className="font-mono text-[#0F172A] mt-0.5 truncate">{awsInfo?.dynamodb_table || '—'}</p>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}
