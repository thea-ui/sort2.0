import React, { useState, useEffect } from 'react';
import { RefreshCw, Settings, Clock, CheckCircle2, XCircle, AlertTriangle, Loader2, Users, ShieldCheck, Recycle, WifiOff } from 'lucide-react';
import { apiService } from '../../../../services/api';
import { useToast } from '../../../../hooks/useToast';
import { LoadingState } from '../../../../components/common/LoadingState';

/**
 * Sync failures are stored as raw upstream bodies. Translate the two common
 * causes into an actionable sentence while keeping the raw text available for
 * support/debugging.
 */
function describeSyncError(raw: string): { summary: string; details: string | null } {
  const text = (raw || '').trim();
  if (!text) return { summary: 'The last sync failed.', details: null };

  if (/INVALID_INTEGRATION_KEY/i.test(text)) {
    return {
      summary:
        'EnrollPro rejected SORT’s integration key. Update ENROLLPRO_SYNC_SECRET in server/.env with the current key, restart the server, then retry the sync.',
      details: text,
    };
  }

  if (/fetch failed|timed out|timeout|ECONNREFUSED|ENOTFOUND|network|aborted|socket hang up/i.test(text)) {
    return {
      summary:
        'EnrollPro could not be reached. Check that the EnrollPro server and the Tailscale connection are online, then retry the sync.',
      details: text,
    };
  }

  return { summary: text, details: null };
}

interface SyncStatus {
  lastSync: {
    id: string;
    status: string;
    recordsPulled: number;
    recordsCreated: number;
    recordsUpdated: number;
    recordsDeleted: number;
    durationMs: number;
    schoolYearLabel: string;
    error: string;
    message: string | null;
    createdAt: string;
  } | null;
  history: Array<{
    id: string;
    status: string;
    recordsPulled: number;
    recordsCreated: number;
    recordsUpdated: number;
    recordsDeleted: number;
    durationMs: number;
    message?: string | null;
    createdAt: string;
  }>;
}

interface AdminSyncSettingsTabProps {
  /** Jump to the Data Seeder after a successful bulk sync. */
  onOpenDataSeeder?: () => void;
}

export const AdminSyncSettingsTab: React.FC<AdminSyncSettingsTabProps> = ({ onOpenDataSeeder }) => {
  const [syncMode, setSyncMode] = useState<'MANUAL' | 'AUTO'>('MANUAL');
  const [intervalMinutes, setIntervalMinutes] = useState(60);
  const [binResetEnabled, setBinResetEnabled] = useState(true);
  const [binResetTime, setBinResetTime] = useState('18:00');
  const [offlineAuthCacheEnabled, setOfflineAuthCacheEnabled] = useState(true);
  const [offlineAuthCacheMaxDays, setOfflineAuthCacheMaxDays] = useState(30);
  const [syncStatus, setSyncStatus] = useState<SyncStatus | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loginReadiness, setLoginReadiness] = useState<{ ready: number; total: number } | null>(null);
  const toast = useToast();

  const loadSettings = async () => {
    try {
      const settings = await apiService.getSettings();
      if (settings) {
        setSyncMode(settings.syncMode || 'MANUAL');
        setIntervalMinutes(settings.syncIntervalMinutes || 60);
        setBinResetEnabled(settings.binResetEnabled !== false);
        setBinResetTime(settings.binResetTime || '18:00');
        setOfflineAuthCacheEnabled(settings.offlineAuthCacheEnabled !== false);
        setOfflineAuthCacheMaxDays(settings.offlineAuthCacheMaxDays || 30);
      }
    } catch (err) {
      console.warn('Failed to load sync settings:', err);
    }
  };

  const loadStatus = async () => {
    try {
      setSyncStatus(await apiService.getSyncStatus());
    } catch (err) {
      console.warn('Failed to load sync status:', err);
    }
  };

  const loadLoginReadiness = async () => {
    try {
      const users = await apiService.getUsers();
      if (users && Array.isArray(users)) {
        // Only currently-enrolled learners can sign in; archived (ALUMNI) accounts
    // must not be counted as login-ready.
    const students = users.filter((u: any) => u.role === 'STUDENT' && u.syncSource === 'ENROLLPRO' && !u.archivedAt);
        const ready = students.filter((u: any) => u.portalAccountActive !== false).length;
        setLoginReadiness({ ready, total: students.length });
      }
    } catch (err) {
      console.warn('Failed to load login readiness:', err);
    }
  };

  useEffect(() => {
    Promise.all([loadSettings(), loadStatus(), loadLoginReadiness()]).finally(() => setLoading(false));
  }, []);

  const showToast = (type: 'success' | 'error', message: string) => {
    if (type === 'success') toast.success(message);
    else toast.error(message);
  };

  const handleSaveSettings = async () => {
    setSaving(true);
    try {
      await apiService.updateSettings({ syncMode, syncIntervalMinutes: intervalMinutes, binResetEnabled, binResetTime });
      showToast('success', 'Settings saved — daily bin reset updated');
    } catch {
      showToast('error', 'Failed to save settings');
    }
    setSaving(false);
  };

  const handleSaveOfflineAuth = async () => {
    setSaving(true);
    try {
      await apiService.updateSettings({ offlineAuthCacheEnabled, offlineAuthCacheMaxDays });
      showToast('success', 'Offline sign-in settings saved');
    } catch {
      showToast('error', 'Failed to save offline sign-in settings');
    }
    setSaving(false);
  };

  const handleRunSync = async () => {
    setSyncing(true);
    try {
      await apiService.runBulkSync();
      showToast('success', 'Sync completed successfully');
      await loadStatus();
    } catch (err: any) {
      showToast('error', err?.message || 'Sync failed — server unreachable');
    }
    setSyncing(false);
  };

  const formatDate = (dateStr: string) => {
    const d = new Date(dateStr);
    return d.toLocaleString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric',
      hour: 'numeric', minute: '2-digit', hour12: true,
    });
  };

  const formatDuration = (ms: number) => {
    if (ms < 1000) return `${ms}ms`;
    return `${(ms / 1000).toFixed(1)}s`;
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'SUCCESS': return <CheckCircle2 size={14} className="text-emerald-500" />;
      case 'PARTIAL': return <AlertTriangle size={14} className="text-amber-500" />;
      case 'FAILED': return <XCircle size={14} className="text-rose-500" />;
      default: return null;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'SUCCESS': return 'text-emerald-600 bg-emerald-50 border-emerald-200';
      case 'PARTIAL': return 'text-amber-600 bg-amber-50 border-amber-200';
      case 'FAILED': return 'text-rose-600 bg-rose-50 border-rose-200';
      default: return 'text-gray-600 bg-gray-50 border-gray-200';
    }
  };

  const lastSyncError = syncStatus?.lastSync?.error
    ? describeSyncError(syncStatus.lastSync.error)
    : null;

  if (loading) {
    return <LoadingState label="Loading sync settings…" />;
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div>
        <h3 className="text-lg font-bold text-foreground flex items-center gap-2">
          <Settings size={22} className="text-[var(--accent)]" />
          Sync & Integrations
        </h3>
        <p className="text-sm text-[var(--text-strong)]/50 mt-0.5">
          Manage EnrollPro synchronization settings and view sync history.
        </p>
      </div>

      {/* Sync Mode Card */}
      <div className="rounded-2xl border border-[var(--primary)]/10 bg-white p-6 space-y-4">
        <h4 className="text-lg font-bold text-[var(--text-strong)]">Sync Mode</h4>

        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => setSyncMode('MANUAL')}
            className={`flex-1 px-4 py-3 rounded-xl text-sm font-bold border-2 transition-all ${
              syncMode === 'MANUAL'
                ? 'border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_5%,white)] text-[var(--accent)]'
                : 'border-gray-200 bg-gray-50 text-gray-500 hover:border-gray-300'
            }`}
          >
            Manual
          </button>
          <button
            type="button"
            onClick={() => setSyncMode('AUTO')}
            className={`flex-1 px-4 py-3 rounded-xl text-sm font-bold border-2 transition-all ${
              syncMode === 'AUTO'
                ? 'border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_5%,white)] text-[var(--accent)]'
                : 'border-gray-200 bg-gray-50 text-gray-500 hover:border-gray-300'
            }`}
          >
            Automatic
          </button>
        </div>

        {syncMode === 'AUTO' && (
          <div className="space-y-2">
            <label className="text-xs font-bold text-[var(--text-strong)]/50 uppercase tracking-wider">
              Sync Interval (minutes)
            </label>
            <input
              type="number"
              min={5}
              max={1440}
              value={intervalMinutes}
              onChange={(e) => setIntervalMinutes(Math.max(5, parseInt(e.target.value) || 60))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--primary)]/10 bg-[color-mix(in_srgb,var(--background)_60%,white)] text-sm text-[var(--text-strong)] outline-none focus:border-[var(--accent)] focus:bg-white transition-all"
            />
            <p className="text-xs text-[var(--text-strong)]/40">
              Minimum 5 minutes. Sync will run automatically at this interval.
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={handleSaveSettings}
          disabled={saving}
          className="px-5 py-2.5 bg-[var(--accent)] hover:bg-[var(--accent-dark)] text-white text-sm font-bold rounded-xl shadow-sm flex items-center gap-2 cursor-pointer transition-all disabled:opacity-50"
        >
          {saving ? <Loader2 size={14} className="animate-spin" /> : <Settings size={14} />}
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </div>

      {/* Manual Sync Card */}
      <div className="rounded-2xl border border-[var(--primary)]/10 bg-white p-6 space-y-4">
        <h4 className="text-lg font-bold text-[var(--text-strong)]">Run Bulk Sync</h4>
        <p className="text-sm text-[var(--text-strong)]/50">
          Pull users, school-year rollovers and term calendars from EnrollPro now. This runs the same sync engine
          as the CLI command and the automatic scheduler.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleRunSync}
            disabled={syncing}
            className="px-6 py-3 bg-[var(--accent)] hover:bg-[var(--accent-dark)] text-white text-sm font-bold rounded-xl shadow-md flex items-center gap-2 cursor-pointer transition-all disabled:opacity-50"
          >
            <RefreshCw size={16} className={syncing ? 'animate-spin' : ''} />
            {syncing ? 'Syncing...' : 'Run Bulk Sync Now'}
          </button>
          <p className="text-xs text-[var(--text-strong)]/40">
            {onOpenDataSeeder ? (
              <>
                Need demo activity? After syncing,{' '}
                <button
                  type="button"
                  onClick={onOpenDataSeeder}
                  className="font-bold text-[var(--accent)] underline decoration-[var(--accent)]/30 underline-offset-2 hover:decoration-[var(--accent)] cursor-pointer"
                >
                  generate a school year in Data Seeder
                </button>
                .
              </>
            ) : (
              'Syncs learners, faculty, staff and school years.'
            )}
          </p>
        </div>
      </div>

      {/* Daily Bin Reset Card */}
      <div className="rounded-2xl border border-[var(--primary)]/10 bg-white p-6 space-y-4">
        <h4 className="text-lg font-bold text-[var(--text-strong)] flex items-center gap-2">
          <Recycle size={18} className="text-rose-500" />
          Daily Bin Reset
        </h4>
        <p className="text-sm text-[var(--text-strong)]/50">
          The school clears all bins at the configured time each day. At reset, bin fill levels return to 0.
          Stale waste reports still pending are auto-expired, and waste dispatches that MRF has not completed
          during the day expire too — neutral, no penalties, no point changes. Asset reports are never touched.
          Reporter ranks also restart at this time each day, so the next collected report counts as 1st
          Reporter again.
        </p>

        <div className="flex flex-wrap items-center gap-5">
          <label className="flex items-center gap-2 text-sm font-bold text-[var(--text-strong)] cursor-pointer">
            <input
              type="checkbox"
              checked={binResetEnabled}
              onChange={(e) => setBinResetEnabled(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent)]"
            />
            Enable daily bin reset
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-bold text-[var(--text-strong)]/50 uppercase tracking-wider">Reset Time (24h)</span>
            <input
              type="time"
              value={binResetTime}
              onChange={(e) => setBinResetTime(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl border border-[var(--primary)]/10 bg-[color-mix(in_srgb,var(--background)_60%,white)] text-sm text-[var(--text-strong)] outline-none focus:border-[var(--accent)] focus:bg-white transition-all"
            />
          </label>
        </div>

        <button
          type="button"
          onClick={handleSaveSettings}
          disabled={saving}
          className="px-5 py-2.5 bg-[var(--accent)] hover:bg-[var(--accent-dark)] text-white text-sm font-bold rounded-xl shadow-sm flex items-center gap-2 cursor-pointer transition-all disabled:opacity-50"
        >
          {saving ? <Loader2 size={14} className="animate-spin" /> : <Settings size={14} />}
          {saving ? 'Saving...' : 'Save Bin Reset'}
        </button>
      </div>

      {/* Offline Sign-In Cache Card */}
      <div className="rounded-2xl border border-[var(--primary)]/10 bg-white p-6 space-y-4">
        <h4 className="text-lg font-bold text-[var(--text-strong)] flex items-center gap-2">
          <WifiOff size={18} className="text-amber-500" />
          Offline Sign-In (EnrollPro outage fallback)
        </h4>
        <p className="text-sm text-[var(--text-strong)]/50">
          After each successful sign-in, SORT keeps a bcrypt hash of that password so users can still sign in
          while EnrollPro is unreachable. Online EnrollPro responses always win — a password change or forced
          reset on EnrollPro takes effect immediately. Turn this off to fail closed during outages instead.
        </p>

        <div className="flex flex-wrap items-center gap-5">
          <label className="flex items-center gap-2 text-sm font-bold text-[var(--text-strong)] cursor-pointer">
            <input
              type="checkbox"
              checked={offlineAuthCacheEnabled}
              onChange={(e) => setOfflineAuthCacheEnabled(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent)]"
            />
            Allow offline sign-in with last verified password
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-bold text-[var(--text-strong)]/50 uppercase tracking-wider">
              Max cache age (days)
            </span>
            <input
              type="number"
              min={1}
              max={365}
              value={offlineAuthCacheMaxDays}
              onChange={(e) => setOfflineAuthCacheMaxDays(Math.max(1, Math.min(365, parseInt(e.target.value) || 30)))}
              className="w-28 px-3.5 py-2.5 rounded-xl border border-[var(--primary)]/10 bg-[color-mix(in_srgb,var(--background)_60%,white)] text-sm text-[var(--text-strong)] outline-none focus:border-[var(--accent)] focus:bg-white transition-all"
            />
            <span className="text-xs text-[var(--text-strong)]/40">
              Older cached passwords stop working during outages.
            </span>
          </label>
        </div>

        <button
          type="button"
          onClick={handleSaveOfflineAuth}
          disabled={saving}
          className="px-5 py-2.5 bg-[var(--accent)] hover:bg-[var(--accent-dark)] text-white text-sm font-bold rounded-xl shadow-sm flex items-center gap-2 cursor-pointer transition-all disabled:opacity-50"
        >
          {saving ? <Loader2 size={14} className="animate-spin" /> : <Settings size={14} />}
          {saving ? 'Saving...' : 'Save Offline Sign-In'}
        </button>
      </div>

      {/* Last Sync Summary */}
      {syncStatus?.lastSync && (
        <div className="rounded-2xl border border-[var(--primary)]/10 bg-white p-6 space-y-4">
          <h4 className="text-lg font-bold text-[var(--text-strong)]">Last Sync</h4>

          <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${getStatusColor(syncStatus.lastSync.status)}`}>
            {getStatusIcon(syncStatus.lastSync.status)}
            {syncStatus.lastSync.status}
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-3">
            <div>
              <p className="text-[10px] font-bold text-[var(--text-strong)]/40 uppercase tracking-wider">Pulled</p>
              <p className="text-xl font-black text-[var(--text-strong)]">{syncStatus.lastSync.recordsPulled}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold text-[var(--text-strong)]/40 uppercase tracking-wider">Created</p>
              <p className="text-xl font-black text-emerald-600">{syncStatus.lastSync.recordsCreated}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold text-[var(--text-strong)]/40 uppercase tracking-wider">Updated</p>
              <p className="text-xl font-black text-[var(--text-strong)]">{syncStatus.lastSync.recordsUpdated}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold text-[var(--text-strong)]/40 uppercase tracking-wider">Archived</p>
              <p className="text-xl font-black text-rose-600">{syncStatus.lastSync.recordsDeleted}</p>
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs text-[var(--text-strong)]/50">
            <span className="flex items-center gap-1">
              <Clock size={12} />
              {formatDate(syncStatus.lastSync.createdAt)}
            </span>
            <span>Duration: {formatDuration(syncStatus.lastSync.durationMs || 0)}</span>
            {syncStatus.lastSync.schoolYearLabel && <span>SY: {syncStatus.lastSync.schoolYearLabel}</span>}
          </div>

          {syncStatus.lastSync.message && (
            <div className="mt-2 p-3 bg-[color-mix(in_srgb,var(--primary)_10%,white)] border border-[var(--primary)]/25 rounded-xl text-xs text-[var(--text-strong)] font-semibold flex items-start gap-2">
              <AlertTriangle size={13} className="text-[var(--text-strong)] shrink-0 mt-0.5" />
              <span>{syncStatus.lastSync.message}</span>
            </div>
          )}

          {lastSyncError && (
            <div className="mt-2 rounded-xl border border-rose-100 bg-rose-50 p-3 text-xs text-rose-700">
              <div className="flex items-start gap-2">
                <AlertTriangle size={13} className="mt-0.5 shrink-0" />
                <p className="font-semibold leading-relaxed">{lastSyncError.summary}</p>
              </div>
              {lastSyncError.details && (
                <details className="mt-2">
                  <summary className="cursor-pointer text-[11px] font-bold text-rose-700/70">
                    Technical details
                  </summary>
                  <pre className="mt-1.5 max-h-40 overflow-auto whitespace-pre-wrap break-words font-mono text-[10px] leading-relaxed text-rose-700/80">
                    {lastSyncError.details}
                  </pre>
                </details>
              )}
            </div>
          )}
        </div>
      )}

      {/* Login Readiness Summary */}
      {loginReadiness && (
        <div className="rounded-2xl border border-[var(--primary)]/10 bg-white p-6 space-y-4">
          <h4 className="text-lg font-bold text-[var(--text-strong)] flex items-center gap-2">
            <ShieldCheck size={18} className="text-[var(--accent)]" />
            Student Login Readiness
          </h4>
          <p className="text-sm text-[var(--text-strong)]/50">
            Students with active EnrollPro portal accounts who can log in to SORT.
          </p>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-3">
              <Users size={20} className="text-[var(--accent)]" />
              <div>
                <p className="text-2xl font-black text-[var(--text-strong)]">
                  {loginReadiness.ready}
                  <span className="text-base font-bold text-[var(--text-strong)]/40"> / {loginReadiness.total}</span>
                </p>
                <p className="text-[10px] font-bold text-[var(--text-strong)]/40 uppercase tracking-wider">Students Login-Ready</p>
              </div>
            </div>
            {loginReadiness.ready < loginReadiness.total && (
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-xs font-bold">
                <AlertTriangle size={12} />
                {loginReadiness.total - loginReadiness.ready} student{loginReadiness.total - loginReadiness.ready !== 1 ? 's' : ''} without an activated EnrollPro portal account
              </div>
            )}
            {loginReadiness.ready === loginReadiness.total && loginReadiness.total > 0 && (
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
                <CheckCircle2 size={12} />
                All students can log in
              </div>
            )}
          </div>
        </div>
      )}

      {/* Sync History */}
      {syncStatus?.history && syncStatus.history.length > 0 && (
        <div className="rounded-2xl border border-[var(--primary)]/10 bg-white p-6 space-y-4">
          <h4 className="text-lg font-bold text-[var(--text-strong)]">Sync History</h4>

          <div className="space-y-2 max-h-64 overflow-y-auto">
            {syncStatus.history.map((log) => (
              <div
                key={log.id}
                className="flex items-center justify-between px-4 py-3 rounded-xl bg-[color-mix(in_srgb,var(--background)_60%,white)] border border-[var(--primary)]/5"
              >
                <div className="flex items-center gap-3">
                  {getStatusIcon(log.status)}
                  <div>
                    <p className="text-xs font-bold text-[var(--text-strong)]">{log.status}</p>
                    <p className="text-[10px] text-[var(--text-strong)]/40">{formatDate(log.createdAt)}</p>
                  </div>
                </div>
                <div className="flex items-center gap-4 text-xs text-[var(--text-strong)]/50">
                  <span>{log.recordsPulled} pulled</span>
                  <span>{log.recordsCreated} created</span>
                  <span>{log.recordsUpdated} updated</span>
                  <span>{log.recordsDeleted} archived</span>
                  <span>{formatDuration(log.durationMs || 0)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
