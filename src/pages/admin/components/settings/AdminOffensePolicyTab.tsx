import React, { useEffect, useRef, useState } from 'react';
import { AlertOctagon, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { apiService } from '../../../../services/api';
import { useOffensePolicy, primeOffensePolicy } from '../../../../hooks/useOffensePolicy';
import {
  DEFAULT_OFFENSE_POLICY,
  MAX_OFFENSE_TIERS,
  MAX_OFFENSE_POINTS,
  MAX_SUSPENSION_HOURS,
  MIN_SUSPENSION_HOURS,
  normalizeOffensePolicy,
  offenseLevelLabel,
  type OffensePolicyTier,
  type OffenseSeverity,
} from '../../../../utils/offensePolicy';

const ACTION_OPTIONS: Array<{ value: OffenseSeverity; label: string }> = [
  { value: 'WARNING', label: 'Log only (warning)' },
  { value: 'DEDUCT', label: 'Deduct points' },
  { value: 'SUSPENSION', label: 'Suspend account' },
];

function cloneTiers(tiers: OffensePolicyTier[]): OffensePolicyTier[] {
  return tiers.map((tier) => ({ ...tier }));
}

function tierForAction(action: OffenseSeverity, current: OffensePolicyTier): OffensePolicyTier {
  if (action === 'WARNING') return { action, points: 0, hours: 0 };
  if (action === 'DEDUCT') {
    return { action, points: current.points > 0 ? current.points : 10, hours: 0 };
  }
  return { action, points: 0, hours: current.hours > 0 ? current.hours : 24 };
}

export const AdminOffensePolicyTab: React.FC = () => {
  const policy = useOffensePolicy();
  const [tiers, setTiers] = useState<OffensePolicyTier[]>(() => cloneTiers(policy.tiers));
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const dirtyRef = useRef(false);

  useEffect(() => {
    if (dirtyRef.current) return;
    setTiers(cloneTiers(policy.tiers));
  }, [policy]);

  const updateTier = (index: number, next: OffensePolicyTier) => {
    dirtyRef.current = true;
    setTiers((prev) => prev.map((tier, i) => (i === index ? next : tier)));
    setNotice(null);
  };

  const setTierAction = (index: number, action: OffenseSeverity) => {
    const current = tiers[index];
    updateTier(index, tierForAction(action, current));
  };

  const addTier = () => {
    dirtyRef.current = true;
    setTiers((prev) => {
      if (prev.length >= MAX_OFFENSE_TIERS) return prev;
      return [...prev, { ...prev[prev.length - 1] }];
    });
    setNotice(null);
  };

  const removeTier = (index: number) => {
    dirtyRef.current = true;
    setTiers((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== index)));
    setNotice(null);
  };

  const resetDefaults = () => {
    dirtyRef.current = true;
    setTiers(cloneTiers(DEFAULT_OFFENSE_POLICY.tiers));
    setNotice('Defaults restored locally. Save to apply.');
    setError(null);
  };

  const handleSave = async () => {
    if (saving) return;
    const normalized = normalizeOffensePolicy({ version: 1, tiers });
    if (!normalized) {
      setError('One or more tiers are invalid. Check the action, points, and hours.');
      return;
    }

    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const saved = await apiService.updateOffensePolicy(normalized);
      const applied = normalizeOffensePolicy(saved) ?? normalized;
      primeOffensePolicy(applied);
      dirtyRef.current = false;
      setTiers(cloneTiers(applied.tiers));
      setNotice('Offense policy saved. New offenses use this ladder immediately.');
    } catch (err: any) {
      setError(err?.message || 'Failed to save the offense policy.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="bg-white/90 backdrop-blur-md border border-white/80 rounded-2xl p-5 sm:p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-base font-black text-[var(--text-strong)]">
              <AlertOctagon size={18} className="text-[var(--danger)]" />
              Offense Policy
            </h3>
            <p className="mt-1 max-w-2xl text-xs font-medium text-[var(--text-strong)]/55">
              Define what happens for each offense count. The last tier repeats for every higher offense.
              The server applies this ladder automatically; no per-account offense selection is needed.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={resetDefaults}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--primary)]/10 bg-white px-3 py-2 text-[11px] font-bold text-[var(--text-strong)]/70 hover:bg-[var(--background)]"
            >
              <RotateCcw size={13} />
              Reset defaults
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-[11px] font-bold text-white shadow-sm hover:bg-[var(--accent-dark)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Save size={13} />
              {saving ? 'Saving...' : 'Save policy'}
            </button>
          </div>
        </div>

        {notice && (
          <div className="mt-4 rounded-xl border border-[var(--accent)]/25 bg-[var(--accent)]/10 px-3 py-2 text-[11px] font-semibold text-[var(--accent-dark)]">
            {notice}
          </div>
        )}
        {error && (
          <div className="mt-4 rounded-xl border border-[var(--danger)]/25 bg-[var(--danger)]/5 px-3 py-2 text-[11px] font-semibold text-[var(--danger-strong)]" role="alert">
            {error}
          </div>
        )}

        <div className="mt-5 space-y-2">
          {tiers.map((tier, index) => {
            const isLast = index === tiers.length - 1;
            return (
              <div
                key={`tier-${index}`}
                className="grid grid-cols-1 items-end gap-2 rounded-2xl border border-[var(--primary)]/10 bg-[var(--background)]/70 p-3 sm:grid-cols-[minmax(110px,1fr)_minmax(170px,1.2fr)_minmax(110px,0.8fr)_minmax(110px,0.8fr)_auto]"
              >
                <div>
                  <p className="text-[10px] font-black uppercase tracking-wider text-[var(--text-strong)]/40">
                    {offenseLevelLabel(index + 1)}
                  </p>
                  {isLast && (
                    <p className="mt-0.5 text-[9px] font-semibold text-[var(--accent-dark)]">
                      Repeats for higher counts
                    </p>
                  )}
                </div>

                <div>
                  <label className="text-[9px] font-bold uppercase tracking-wider text-[var(--text-strong)]/35">
                    Action
                  </label>
                  <select
                    value={tier.action}
                    onChange={(event) => setTierAction(index, event.target.value as OffenseSeverity)}
                    className="mt-1 w-full rounded-xl border border-[var(--primary)]/10 bg-white px-3 py-2 text-xs font-semibold text-[var(--text-strong)] outline-none focus:border-[var(--accent)]"
                  >
                    {ACTION_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[9px] font-bold uppercase tracking-wider text-[var(--text-strong)]/35">
                    Points
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={MAX_OFFENSE_POINTS}
                    step={1}
                    disabled={tier.action !== 'DEDUCT'}
                    value={tier.points}
                    onChange={(event) =>
                      updateTier(index, {
                        ...tier,
                        points: Math.min(MAX_OFFENSE_POINTS, Math.max(0, Number(event.target.value) || 0)),
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-[var(--primary)]/10 bg-white px-3 py-2 text-xs font-semibold text-[var(--text-strong)] outline-none focus:border-[var(--accent)] disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-400"
                  />
                </div>

                <div>
                  <label className="text-[9px] font-bold uppercase tracking-wider text-[var(--text-strong)]/35">
                    Hours
                  </label>
                  <input
                    type="number"
                    min={MIN_SUSPENSION_HOURS}
                    max={MAX_SUSPENSION_HOURS}
                    step={1}
                    disabled={tier.action !== 'SUSPENSION'}
                    value={tier.hours}
                    onChange={(event) =>
                      updateTier(index, {
                        ...tier,
                        hours: Math.min(
                          MAX_SUSPENSION_HOURS,
                          Math.max(MIN_SUSPENSION_HOURS, Number(event.target.value) || MIN_SUSPENSION_HOURS)
                        ),
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-[var(--primary)]/10 bg-white px-3 py-2 text-xs font-semibold text-[var(--text-strong)] outline-none focus:border-[var(--accent)] disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-400"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => removeTier(index)}
                  disabled={tiers.length <= 1}
                  aria-label={`Remove ${offenseLevelLabel(index + 1)}`}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--danger)]/15 bg-white text-[var(--danger)] hover:bg-[var(--danger)]/5 disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={addTier}
          disabled={tiers.length >= MAX_OFFENSE_TIERS}
          className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-dashed border-[var(--primary)]/20 px-3 py-2 text-[11px] font-bold text-[var(--text-strong)]/60 hover:border-[var(--accent)]/40 hover:text-[var(--accent-dark)] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Plus size={13} />
          Add tier (max {MAX_OFFENSE_TIERS})
        </button>
      </div>

      <div className="rounded-2xl border border-[var(--accent)]/15 bg-[var(--accent)]/5 p-4">
        <p className="text-[11px] font-bold text-[var(--text-strong)]">Current ladder</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {tiers.map((tier, index) => (
            <span
              key={`summary-${index}`}
              className="rounded-full border border-[var(--primary)]/10 bg-white px-2.5 py-1 text-[10px] font-semibold text-[var(--text-strong)]/70"
            >
              {offenseLevelLabel(index + 1)}: {tier.action === 'WARNING'
                ? 'Log only'
                : tier.action === 'DEDUCT'
                  ? `-${tier.points} pts`
                  : `${tier.hours}h suspension`}
              {index === tiers.length - 1 ? ' (repeats)' : ''}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
};
