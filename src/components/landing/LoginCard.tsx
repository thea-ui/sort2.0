import React, { useState } from 'react';
import { useMockData } from '../../hooks/useMockData';
import { toast } from '../../hooks/useToast';
import { Lock, ArrowRight, AlertCircle, Eye, EyeOff } from 'lucide-react';
import { getLoginErrorMessage, ROLE_PORTAL_MESSAGE } from '../../utils/loginErrors';

interface LoginCardProps {
  onAuthenticated: () => void;
}

export const LoginCard: React.FC<LoginCardProps> = ({ onAuthenticated }) => {
  const { login, logout } = useMockData();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !password.trim()) {
      setError('Please fill in both fields to continue.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await login(password, identifier, 'STAFF');
      setLoading(false);
      if (result.ok) {
        if (result.offlineAuth) {
          toast.info('EnrollPro is offline — you were signed in with your last verified password.');
        }
        if (result.user.role !== 'STUDENT' && result.user.role !== 'TEACHER') {
          // Server enforces portal admission; this is a legacy-server fallback
          // that must never leave a wrong-portal session alive.
          logout();
          setError(ROLE_PORTAL_MESSAGE);
        } else {
          onAuthenticated();
        }
      } else {
        setError(getLoginErrorMessage(result.code, result.message));
      }
    } catch {
      setLoading(false);
      setError('Authentication failed. Please verify your credentials.');
    }
  };

  return (
    <div id="login-card" className="scroll-mt-20 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-lg sm:scroll-mt-0">
      {/* Top accent bar */}
        <div className="h-[3px] w-full bg-gradient-to-r from-[var(--primary)] via-[var(--accent)] to-[var(--gold)]" />

      <div className="p-5 sm:p-7">
        {/* Header */}
        <div className="mb-5 flex items-center gap-3 sm:mb-6">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent)]/10 ring-1 ring-[var(--accent)]/20">
            <Lock size={17} className="text-[var(--accent)]" strokeWidth={2} />
          </div>
          <div>
            <h2 className="text-base font-extrabold tracking-tight text-gray-900">SORT Login</h2>
            <p className="text-[10px] text-gray-400 sm:text-[11px]">Students use LRN · Staff use Employee ID</p>
          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3">
            <AlertCircle size={14} className="mt-0.5 shrink-0 text-red-500" strokeWidth={2} />
            <p className="text-[11px] leading-relaxed text-red-700">{error}</p>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-widest text-gray-400">
              LRN / Employee ID
            </label>
            <input
              type="text"
              required
              placeholder="Enter your LRN or Employee ID"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-3 text-base text-gray-900 placeholder-gray-300 outline-none transition-all focus:border-emerald-400 focus:bg-white focus:ring-2 focus:ring-emerald-100 sm:rounded-lg sm:py-2.5 sm:text-sm"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-widest text-gray-400">
              Password
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-3 pr-10 text-base text-gray-900 placeholder-gray-300 outline-none transition-all focus:border-emerald-400 focus:bg-white focus:ring-2 focus:ring-emerald-100 sm:rounded-lg sm:py-2.5 sm:text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-300 hover:text-gray-500 transition-colors"
              >
                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="group mt-1 flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] py-3.5 text-sm font-bold text-[var(--on-accent)] shadow-md shadow-[var(--accent)]/25 transition-all hover:bg-[var(--accent-dark)] disabled:cursor-not-allowed disabled:opacity-60 sm:py-3"
          >
            {loading ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                Verifying…
              </>
            ) : (
              <>
                Sign In
                <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" strokeWidth={2.5} />
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
