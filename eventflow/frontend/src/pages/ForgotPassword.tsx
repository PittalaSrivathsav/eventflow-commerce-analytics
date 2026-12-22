import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Loader2, Mail, CheckCircle2 } from 'lucide-react';
import { apiRequest } from '@/services/api';
import { Logo } from '@/components/Logo';
import { ParticleWave3D } from '@/components/ParticleWave3D';

export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [devToken, setDevToken] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setDevToken('');

    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ message: string; dev_reset_token?: string }>(
        '/auth/forgot-password',
        {
          method: 'POST',
          body: JSON.stringify({ email: email.trim() }),
        }
      );
      setSuccessMsg(res.message);
      if (res.dev_reset_token) {
        setDevToken(res.dev_reset_token);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to process request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-[#FFFFFF] flex flex-col justify-center items-center p-4 overflow-hidden">
      <div className="absolute inset-0">
        <ParticleWave3D density={220} />
      </div>
      <div className="relative z-10 w-full max-w-md space-y-6">
        <div className="flex justify-center">
          <Logo />
        </div>

        <div className="ef-card p-7 space-y-6 backdrop-blur-md bg-white/85 shadow-xl">
          <div className="space-y-1.5 text-center">
            <h1 className="text-2xl font-bold text-[#0F172A]">Forgot password</h1>
            <p className="text-sm text-[#64748B]">
              Enter your email address to receive password reset instructions
            </p>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-[#FEE2E2] border border-[#FECACA] text-sm text-[#B91C1C]">
              {error}
            </div>
          )}

          {successMsg && (
            <div className="p-3.5 rounded-xl bg-[#DCFCE7] border border-[#BBF7D0] text-sm text-[#15803D] space-y-2">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
              {devToken && (
                <div className="pt-2 border-t border-[#BBF7D0] text-xs text-[#0F172A]">
                  <p className="text-[#475569] mb-1">Local Dev Mode — Reset link:</p>
                  <Link
                    to={`/reset-password?token=${encodeURIComponent(devToken)}`}
                    className="text-[#2563EB] underline break-all"
                  >
                    Proceed to Reset Password
                  </Link>
                </div>
              )}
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
                />
              </div>
            </div>

            <button type="submit" disabled={submitting} className="ef-btn-primary w-full">
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Sending instructions...
                </>
              ) : (
                'Send reset instructions'
              )}
            </button>
          </form>

          <Link
            to="/login"
            className="flex items-center justify-center gap-1.5 text-sm text-[#64748B] hover:text-[#0F172A]"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to login
          </Link>
        </div>
      </div>
    </div>
  );
}
