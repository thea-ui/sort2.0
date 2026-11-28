import React, { useEffect, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Eye, EyeOff, Loader2, Lock, User } from 'lucide-react';
import { useMockData } from '../../hooks/useMockData';
import { useTheme } from '../../hooks/useTheme';
import { resolveBrandIdentity } from '../../utils/brandIdentity';
import { SortLogo } from '../common/SortLogo';
import { getLoginErrorMessage, ROLE_PORTAL_MESSAGE } from '../../utils/loginErrors';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { FormBanner } from '../common/InlineBanner';
import { PixelGridBackground, PIXEL_GRID_WASH } from '../layout/PixelGridBackground';

export type StaffPortal = 'ADMIN' | 'MRF';

const REMEMBERED_ID_KEY = 'sortv2_remembered_identifier';

export interface PortalFeature {
  icon: LucideIcon;
  title: string;
  description: string;
}

export interface PortalLoginConfig {
  /** Role this terminal admits; other roles get the wrong-portal notice. */
  portal: StaffPortal;
  /** Short badge next to the wordmark, e.g. `ADMIN`. */
  badge: string;
  /** Badge tint — amber for admin, emerald for MRF. */
  badgeClassName: string;
  /** Portal name highlighted in the sign-in prompt, e.g. `Administration Portal`. */
  portalName: string;
  /** Descriptor under the wordmark on the brand panel, e.g. `System Administration Portal`. */
  portalTitle: string;
  /** Glyph shown on the primary action. */
  signInIcon: LucideIcon;
  /** Four capability bullets on the brand panel. */
  features: PortalFeature[];
}

interface PortalLoginProps {
  config: PortalLoginConfig;
  onNavigate: (route: string) => void;
}

/**
 * Staff sign-in screen shared by the Admin console and the MRF terminal.
 *
 * Mirrors the SMART portal login: split brand panel (school identity, wordmark
 * lockup, featured capabilities) beside a pixel-grid panel holding a single
 * card with a brand header, left-aligned welcome copy, inline-icon fields and
 * one brand-colored primary action. Tokens are SORT's semantic surfaces; the
 * panel and action follow the tenant brand (`--theme-primary`) — never a
 * hardcoded hex.
 */
export const PortalLogin: React.FC<PortalLoginProps> = ({ config, onNavigate }) => {
  const { login, logout } = useMockData();
  const { schoolName, schoolAcronym, logoUrl, brandingSource } = useTheme();
  const brandIdentity = resolveBrandIdentity({ schoolName, schoolAcronym, logoUrl, brandingSource });

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // "Remember me" remembers the Employee ID on this device only — never the
  // password and never the session (auth flow/API contract unchanged).
  useEffect(() => {
    const stored = localStorage.getItem(REMEMBERED_ID_KEY);
    if (stored) {
      setIdentifier(stored);
      setRemember(true);
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !password.trim()) {
      setErrorMsg('Employee ID/email and password are required.');
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const result = await login(password, identifier, config.portal);
      setLoading(false);
      if (result.ok) {
        if (result.user.role !== config.portal) {
          // Server enforces portal admission; this is a legacy-server fallback
          // that must never leave a wrong-portal session alive.
          logout();
          setErrorMsg(ROLE_PORTAL_MESSAGE);
        } else {
          if (remember) localStorage.setItem(REMEMBERED_ID_KEY, identifier.trim());
          else localStorage.removeItem(REMEMBERED_ID_KEY);
          onNavigate('dashboard');
        }
      } else {
        setErrorMsg(getLoginErrorMessage(result.code, result.message));
      }
    } catch {
      setLoading(false);
      setErrorMsg('Authentication failed.');
    }
  };

  const { signInIcon: SignInIcon } = config;

  return (
    <div
      className="min-h-screen flex"
      style={{ backgroundColor: '#f8fafc', backgroundImage: PIXEL_GRID_WASH }}
    >
      {/* ── Brand panel (lg and up) ─────────────────────────────────────────── */}
      <aside className="hidden lg:flex lg:w-[55%] xl:w-3/5 relative overflow-hidden bg-[var(--theme-primary)] shrink-0">
        <div className="relative z-10 flex w-full flex-col justify-center px-12 py-12 text-white xl:px-20 xl:py-16">
          <div>
            <p className="text-lg xl:text-xl font-bold uppercase leading-tight tracking-wide text-white">
              {brandIdentity.displayName}
            </p>
            <p className="mt-1 text-sm font-medium text-white/75">
              Waste Reporting and Recovery Tracking System
            </p>
          </div>

          <div className="mt-10">
            <div className="flex items-center gap-3">
              <span className="text-5xl xl:text-6xl font-bold leading-none tracking-tight text-white">
                SORT
              </span>
              <span
                className={`rounded-md px-2 py-0.5 text-xs font-bold uppercase text-white shadow-sm ${config.badgeClassName}`}
              >
                {config.badge}
              </span>
            </div>
            <p className="mt-3 text-lg font-medium text-white/90">{config.portalTitle}</p>
          </div>

          <div className="mt-8 grid max-w-xl gap-3">
            {config.features.map(({ icon: Icon, title, description }) => (
              <div
                key={title}
                className="group flex items-center gap-4 rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-sm transition-all duration-300 hover:border-white/20 hover:bg-white/10"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10 transition-transform duration-300 group-hover:scale-110">
                  <Icon className="h-5 w-5 text-white" />
                </div>
                <div>
                  <h2 className="text-lg font-bold leading-tight text-white">{title}</h2>
                  <p className="mt-0.5 text-sm font-medium text-white/75">{description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </aside>

      {/* ── Form panel ──────────────────────────────────────────────────────── */}
      <main className="relative w-full lg:w-[45%] xl:w-2/5 flex items-center justify-center p-4 sm:p-6 lg:p-8 overflow-y-auto">
        <PixelGridBackground position="absolute" wash={false} />

        <div className="relative z-10 w-full max-w-[460px]">
          <div className="overflow-hidden rounded-3xl border border-border bg-card shadow-[0_24px_64px_-24px_rgba(15,23,42,0.25)]">
            {/* Brand header — mirrors the SMART card lockup, and doubles as the
                only branding on mobile where the brand panel is hidden. */}
            <div className="flex items-center gap-3 border-b border-border/70 px-6 py-5 sm:px-8">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-card shadow-sm">
                <SortLogo size={36} showText={false} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-lg font-bold tracking-tight text-foreground">SORT</span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase text-white ${config.badgeClassName}`}
                  >
                    {config.badge}
                  </span>
                </div>
                {!brandIdentity.isDefault && (
                  <p
                    className="mt-0.5 truncate text-[11px] font-semibold uppercase leading-tight tracking-wide text-muted-foreground"
                    title={brandIdentity.displayName}
                  >
                    {brandIdentity.displayName}
                  </p>
                )}
              </div>
            </div>

            <div className="px-6 pb-8 pt-6 sm:px-8">
              <h1 className="text-[26px] font-bold leading-tight tracking-tight text-foreground">
                Welcome back
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Sign in to access the{' '}
                <span className="font-semibold text-primary">{config.portalName}</span>
              </p>

              {errorMsg && (
                <div className="mt-4">
                  <FormBanner variant="error" title={errorMsg} />
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                <div className="space-y-2">
                  <label htmlFor="portal-identifier" className="text-sm font-medium text-foreground">
                    Employee ID or Email
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="portal-identifier"
                      name="identifier"
                      type="text"
                      required
                      autoFocus
                      autoComplete="username"
                      autoCapitalize="none"
                      spellCheck={false}
                      placeholder="Enter your ID or email"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      className="h-11 rounded-xl bg-muted/40 pl-10"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label htmlFor="portal-password" className="text-sm font-medium text-foreground">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="portal-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="h-11 rounded-xl bg-muted/40 pl-10 pr-12"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 bg-card"
                    >
                      {showPassword ? <EyeOff /> : <Eye />}
                    </Button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-sm">
                  <label className="flex items-center gap-2 cursor-pointer group select-none">
                    <span className="relative flex items-center justify-center">
                      <input
                        type="checkbox"
                        aria-label="Remember me"
                        className="peer h-4 w-4 appearance-none rounded border border-border bg-card checked:bg-primary checked:border-primary transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                        checked={remember}
                        onChange={(e) => setRemember(e.target.checked)}
                      />
                      <svg
                        className="pointer-events-none absolute w-2.5 h-2.5 text-primary-foreground opacity-0 peer-checked:opacity-100 transition-opacity duration-150"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth="3.5"
                        aria-hidden="true"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                    </span>
                    <span className="text-muted-foreground group-hover:text-foreground transition-colors font-medium text-sm">
                      Remember me
                    </span>
                  </label>
                  <p className="ml-auto text-right text-xs font-medium text-muted-foreground">
                    Forgot password? Contact the System Admin.
                  </p>
                </div>

                <Button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 rounded-xl font-semibold hover:opacity-95 hover:shadow-lg hover:shadow-primary/20 active:scale-[0.99] transition-all"
                >
                  {loading ? (
                    <>
                      <Loader2 className="animate-spin" />
                      Verifying…
                    </>
                  ) : (
                    <>
                      <SignInIcon />
                      Sign In
                    </>
                  )}
                </Button>
              </form>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
