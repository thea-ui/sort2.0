import React, { useState, useEffect } from 'react';
import { Edit2, X, Trophy } from 'lucide-react';
import { apiService } from '../../../../services/api';
import { broadcastPresetChange } from '../../../../hooks/useSystemPresets';

interface PointRuleItem {
  id: string;
  rank: number;
  title: string;
  pointsAwarded: number;
  description: string;
}

const DEFAULT_POINT_RULES: PointRuleItem[] = [
  { id: 'p-1', rank: 1, title: '1st Reporter', pointsAwarded: 15, description: '15 points awarded' },
  { id: 'p-2', rank: 2, title: '2nd Reporter', pointsAwarded: 10, description: '10 points awarded' },
  { id: 'p-3', rank: 3, title: '3rd Reporter', pointsAwarded: 5, description: '5 points awarded' },
  { id: 'p-4', rank: 4, title: '4th+ Reporter', pointsAwarded: 0, description: 'No points awarded' },
];

interface MaterialRuleItem {
  code: string;
  label: string;
  points: number;
}

export const AdminPointsSystemTab: React.FC = () => {
  const [pointRules, setPointRules] = useState<PointRuleItem[]>(DEFAULT_POINT_RULES);
  const [editingRule, setEditingRule] = useState<PointRuleItem | null>(null);
  const [materialRules, setMaterialRules] = useState<MaterialRuleItem[]>([]);
  const [savingMaterials, setSavingMaterials] = useState(false);
  const [materialNotice, setMaterialNotice] = useState<string | null>(null);

  useEffect(() => {
    apiService.getPointRules().then((data) => {
      if (Array.isArray(data) && data.length > 0) {
        setPointRules(data);
      }
    }).catch(err => console.warn('Failed to fetch point rules:', err));

    apiService.getMaterialPointRules().then((data) => {
      if (Array.isArray(data)) setMaterialRules(data);
    }).catch(err => console.warn('Failed to fetch material point rules:', err));
  }, []);

  const handleSavePoints = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRule) return;

    const id = editingRule.id;
    const pointsAwarded = Number(editingRule.pointsAwarded);
    const description = pointsAwarded > 0 ? `${pointsAwarded} points awarded` : 'No points awarded';

    setPointRules(prev => prev.map(r => r.id === id ? { ...r, pointsAwarded, description } : r));
    setEditingRule(null);

    try {
      await apiService.updatePointRule(id, { pointsAwarded, description });
    } catch (err) {
      console.error('Failed to update point rule:', err);
    } finally {
      broadcastPresetChange();
    }
  };

  const handleSaveMaterialPoints = async () => {
    setSavingMaterials(true);
    setMaterialNotice(null);
    try {
      const updated = await apiService.updateMaterialPointRules(
        materialRules.map(({ code, points }) => ({ code, points })),
      );
      if (Array.isArray(updated)) setMaterialRules(updated);
      setMaterialNotice('Material points saved.');
    } catch (err) {
      console.error('Failed to save material points:', err);
      setMaterialNotice('Failed to save material points.');
    } finally {
      setSavingMaterials(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="bg-[color-mix(in_srgb,var(--color-amber-500)_10%,white)] border border-amber-500/30 rounded-3xl p-8 shadow-sm space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-bold text-amber-900 flex items-center gap-2">
            <Trophy size={22} className="text-amber-600" />
            Points System Rules
          </h3>
          <p className="text-sm text-amber-900/50 mt-1">
            When the same bin is reported by multiple users, points are awarded based on rank priority after admin verification and MRF collection. Ranks restart at each daily bin reset (default 6:00 PM), so the 1st/2nd/3rd spots open again every day.
          </p>
        </div>
      </div>

      <div className="space-y-3 pt-2">
        {pointRules.map((rule) => {
          const borderClass =
            rule.rank === 1
              ? 'border-amber-200'
              : rule.rank === 2
              ? 'border-[var(--primary)]/25'
              : rule.rank === 3
              ? 'border-orange-200'
              : 'border-gray-200 opacity-60';

          const textClass =
            rule.rank === 1
              ? 'text-amber-600'
              : rule.rank === 2
              ? 'text-[var(--text-strong)]'
              : rule.rank === 3
              ? 'text-orange-600'
              : 'text-gray-500';

          return (
            <div key={rule.id || rule.rank} className={`p-5 bg-white rounded-2xl border ${borderClass} flex justify-between items-center shadow-xs`}>
              <div>
                <p className="font-bold text-[var(--text-strong)] text-sm">{rule.title}</p>
                <p className="text-xs text-[var(--text-strong)]/50">{rule.description}</p>
              </div>
              <div className="flex items-center gap-4">
                <span className={`text-xl font-black ${textClass}`}>{rule.pointsAwarded} pts</span>
                <button
                  type="button"
                  onClick={() => setEditingRule(rule)}
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-sm font-bold flex items-center gap-1.5 shadow-xs cursor-pointer transition-all"
                >
                  <Edit2 size={14} /> Edit
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Edit Points Modal */}
      {editingRule && (
        <div
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-50 flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingRule(null);
          }}
        >
          <div className="bg-white rounded-3xl p-8 w-full max-w-md shadow-2xl border border-white space-y-5 animate-fade-in">
            <div className="flex justify-between items-center border-b border-gray-100 pb-4">
              <h3 className="text-2xl font-black text-[var(--text-strong)]">Edit Points for {editingRule.title}</h3>
              <button type="button" onClick={() => setEditingRule(null)} className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--text-strong)]/10 bg-[var(--text-strong)]/5 text-[var(--text-strong)]/80 shadow-sm transition-colors hover:border-[var(--danger)]/25 hover:bg-[var(--danger)]/10 hover:text-[var(--danger)]" title="Close">
                <X size={18} strokeWidth={2.5} />
              </button>
            </div>

            <form onSubmit={handleSavePoints} className="space-y-4">
              <div>
                <label className="text-xs font-bold text-[var(--text-strong)]/50 uppercase">Points Awarded</label>
                <input
                  type="number"
                  required
                  min={0}
                  value={editingRule.pointsAwarded}
                  onChange={(e) => setEditingRule({ ...editingRule, pointsAwarded: Number(e.target.value) })}
                  className="w-full mt-1.5 p-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-semibold outline-none focus:border-amber-500 text-amber-700"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditingRule(null)} className="px-5 py-2.5 bg-gray-100 text-gray-700 font-bold rounded-xl hover:bg-gray-200 cursor-pointer text-sm">
                  Cancel
                </button>
                <button type="submit" className="px-6 py-2.5 bg-amber-500 hover:bg-amber-600 text-white font-extrabold rounded-xl shadow-md cursor-pointer text-sm">
                  Save Points
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      </div>

      <div className="space-y-4 rounded-3xl border border-[var(--primary)]/10 bg-white p-6 shadow-sm sm:p-8">
        <div>
          <h3 className="text-lg font-bold text-[var(--text-strong)]">Material Bonus Points</h3>
          <p className="mt-1 text-sm text-[var(--text-strong)]/50">
            Students tick the recyclable materials inside the bin. Each selected material earns its own
            points below; Mixed / Others is always 1 point. These are added on top of the rank points.
          </p>
        </div>

        <div className="space-y-2">
          {materialRules.map((rule) => {
            const isMixedOthers = rule.code === 'others';
            return (
              <div
                key={rule.code}
                className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--primary)]/10 bg-[var(--background)]/50 px-4 py-3"
              >
                <span className="text-sm font-bold text-[var(--text-strong)]">{rule.label}</span>
                <div className="flex items-center gap-2">
                  {isMixedOthers ? (
                    <span className="w-20 rounded-xl bg-white px-3 py-2 text-center text-sm font-black text-[var(--text-strong)]/55">
                      1
                    </span>
                  ) : (
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={rule.points}
                      onChange={(e) =>
                        setMaterialRules((prev) =>
                          prev.map((item) =>
                            item.code === rule.code ? { ...item, points: Number(e.target.value) } : item,
                          ),
                        )
                      }
                      className="w-20 rounded-xl border border-[var(--primary)]/15 bg-white px-3 py-2 text-sm font-bold text-[var(--text-strong)] outline-none focus:border-[var(--accent)]"
                    />
                  )}
                  <span className="text-xs font-semibold text-[var(--text-strong)]/45">pts</span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[11px] font-medium text-[var(--text-strong)]/45">
            Mixed / Others is always 1 point.
          </p>
          <button
            type="button"
            onClick={handleSaveMaterialPoints}
            disabled={savingMaterials}
            className="cursor-pointer rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-extrabold text-white shadow-md transition-colors hover:bg-[var(--accent-dark)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {savingMaterials ? 'Saving…' : 'Save material points'}
          </button>
        </div>
        {materialNotice && (
          <p className="text-xs font-semibold text-[var(--text-strong)]/60">{materialNotice}</p>
        )}
      </div>
    </div>
  );
};
