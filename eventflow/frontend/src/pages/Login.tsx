import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Loader2, Lock, Mail, ArrowRight, X } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { Logo } from '@/components/Logo';
import { ParticleWave3D } from '@/components/ParticleWave3D';
import { Tilt3DCard } from '@/components/Tilt3DCard';
import { GoogleAuthButton } from '@/components/GoogleAuthButton';

export function Login() {
  const { login, savedAccounts, switchAccount, removeSavedAccount } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      await login(email.trim(), password, remember);
      addToast('Welcome back to EventFlow.', 'success');
      navigate(email.trim().toLowerCase() === 'admin@eventflow.io' ? '/admin' : '/dashboard');
    } catch (err: any) {
      setError(err.message || 'Login failed. Please check your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-[#FFFFFF] flex flex-col justify-center items-center p-4 overflow-hidden">
      <div className="absolute inset-0">
        <ParticleWave3D density={240} />
      </div>
      <div className="relative z-10 w-full max-w-md space-y-6">
        <div className="flex justify-center">
          <Logo />
        </div>

        <Tilt3DCard intensity={4}>
          <div className="ef-card p-7 space-y-6 backdrop-blur-md bg-white/85 shadow-xl border-[#E2E8F0]">
            <div className="space-y-1.5 text-center">
              <h1 className="text-2xl font-bold text-[#0F172A]">Welcome back</h1>
              <p className="text-sm text-[#64748B]">
                Sign in to access your event grouping &amp; analytics pipeline
              </p>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-[#FEE2E2] border border-[#FECACA] text-sm text-[#B91C1C]">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-[#0F172A]">Email address</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    className="ef-input pl-10"
                    autoComplete="email"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-medium text-[#0F172A]">Password</label>
                  <Link
                    to="/forgot-password"
                    className="text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8]"
                  >
                    Forgot password?
                  </Link>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="ef-input pl-10 pr-10"
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#0F172A]"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2 text-sm text-[#64748B] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                  className="w-4 h-4 rounded border-[#CBD5E1] text-[#2563EB] focus:ring-[#2563EB]"
                />
                Remember me on this device
              </label>

              <button type="submit" disabled={submitting} className="ef-btn-primary w-full">
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Signing in...
                  </>
                ) : (
                  'Sign in'
                )}
              </button>
            </form>

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-[#E2E8F0]" />
              <span className="px-3 text-xs text-[#94A3B8] uppercase">or</span>
              <div className="flex-grow border-t border-[#E2E8F0]" />
            </div>

            <GoogleAuthButton label="Continue with Google" />

            {savedAccounts.length > 0 && (
              <div className="pt-2 border-t border-[#E2E8F0] space-y-2">
                <p className="text-xs font-medium text-[#64748B]">Quick Switch Saved Account</p>
                <div className="space-y-1.5">
                  {savedAccounts.map((acc) => (
                    <div
                      key={acc.user.user_id}
                      className="flex items-center justify-between gap-2 p-2 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]"
                    >
                      <button
                        type="button"
                        onClick={() => switchAccount(acc.user.user_id)}
                        className="flex items-center gap-2.5 min-w-0 flex-1 text-left hover:opacity-80"
                      >
                        <div className="w-7 h-7 rounded-full bg-[#3B82F6]/15 text-[#2563EB] flex items-center justify-center text-xs font-semibold shrink-0">
                          {acc.user.full_name?.charAt(0).toUpperCase() || 'U'}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium text-[#0F172A] truncate">{acc.user.full_name}</p>
                          <p className="text-[11px] text-[#64748B] truncate">{acc.user.email}</p>
                        </div>
                        <ArrowRight className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeSavedAccount(acc.user.user_id)}
                        title="Remove saved account"
                        className="p-1 text-[#94A3B8] hover:text-[#DC2626]"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <p className="text-center text-sm text-[#64748B]">
              Don&apos;t have an account?{' '}
              <Link to="/register" className="text-[#2563EB] hover:text-[#1D4ED8] font-medium">
                Create an account
              </Link>
            </p>
          </div>
        </Tilt3DCard>
      </div>
    </div>
  );
}
