import React, { useState, useEffect } from 'react';
import { Plus, Edit2, Trash2, X, Recycle } from 'lucide-react';
import { apiService } from '../../../../services/api';
import { broadcastPresetChange } from '../../../../hooks/useSystemPresets';
import { ConfirmDialog } from '../../../../components/common/ConfirmDialog';
import { toast } from '../../../../hooks/useToast';

interface WasteTypeItem {
  id: string;
  name: string;
  code: string;
  description: string;
  hexColor: string;
  enabled: boolean;
}

const DEFAULT_WASTE_TYPES: WasteTypeItem[] = [
  { id: 'wt-1', name: 'Biodegradable', code: 'BIODEGRADABLE', description: 'Food scraps, organic matter, garden waste', hexColor: '#10B981', enabled: true },
  { id: 'wt-2', name: 'Non-Biodegradable', code: 'NON_BIODEGRADABLE', description: 'Wrappers, plastic films, sanitary residual', hexColor: '#FF5722', enabled: true },
  { id: 'wt-3', name: 'Recyclable', code: 'RECYCLABLE', description: 'PET bottles, aluminum cans, glass & cardboard', hexColor: '#0091EA', enabled: true },
];

export const AdminWasteTypesTab: React.FC = () => {
  const [wasteTypes, setWasteTypes] = useState<WasteTypeItem[]>(DEFAULT_WASTE_TYPES);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingType, setEditingType] = useState<WasteTypeItem | null>(null);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [hexColor, setHexColor] = useState('#10B981');
  const [saving, setSaving] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<WasteTypeItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    apiService.getWasteTypes().then((data) => {
      if (Array.isArray(data)) {
        setWasteTypes(data);
      }
    }).catch(err => console.warn('Failed to fetch waste types:', err));
  }, []);

  const handleAddWasteType = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || saving) return;

    const newName = name.trim();
    const newDesc = description.trim();
    const newHex = hexColor;
    setSaving(true);

    try {
      const created = await apiService.createWasteType({ name: newName, description: newDesc, hexColor: newHex });
      setWasteTypes(prev => [...prev, created]);
      setShowAddModal(false);
      setName('');
      setDescription('');
      toast.success(`Waste type "${newName}" added — live for all users.`);
      broadcastPresetChange();
    } catch (err) {
      console.error('Failed to create waste type:', err);
      toast.error(`Could not add "${newName}". Please try again.`);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEditWasteType = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingType || !editingType.name.trim()) return;

    const id = editingType.id;
    const updateData = {
      name: editingType.name.trim(),
      description: editingType.description.trim(),
      hexColor: editingType.hexColor,
    };
    const snapshot = wasteTypes;

    setEditingType(null);
    setWasteTypes(prev => prev.map(wt => wt.id === id ? { ...wt, ...updateData } : wt));

    try {
      await apiService.updateWasteType(id, updateData);
      toast.success('Waste type updated — live for all users.');
      broadcastPresetChange();
    } catch (err) {
      console.error('Failed to update waste type:', err);
      setWasteTypes(snapshot);
      toast.error('Update failed — the waste type was reverted.');
    }
  };

  const handleToggleEnabled = async (id: string, currentEnabled: boolean) => {
    const nextEnabled = !currentEnabled;
    const snapshot = wasteTypes;
    setWasteTypes(prev => prev.map(wt => wt.id === id ? { ...wt, enabled: nextEnabled } : wt));

    try {
      await apiService.updateWasteType(id, { enabled: nextEnabled });
      toast.success(`Waste type ${nextEnabled ? 'enabled' : 'disabled'} — live for all users.`);
      broadcastPresetChange();
    } catch (err) {
      console.error('Failed to toggle waste type:', err);
      setWasteTypes(snapshot);
      toast.error('Could not change the waste type status — reverted.');
    }
  };

  const confirmDeleteWasteType = async () => {
    if (!pendingDelete) return;
    const target = pendingDelete;
    setDeleting(true);

    try {
      await apiService.deleteWasteType(target.id);
      setWasteTypes(prev => prev.filter(wt => wt.id !== target.id));
      toast.success(`Waste type "${target.name}" deleted for all users.`);
      broadcastPresetChange();
    } catch (err) {
      console.error('Failed to delete waste type:', err);
      toast.error(`Could not delete "${target.name}". It was kept.`);
    } finally {
      setDeleting(false);
      setPendingDelete(null);
    }
  };

  return (
    <div className="bg-white/90 backdrop-blur-md border border-white/80 rounded-3xl p-8 shadow-sm space-y-5 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-bold text-foreground flex items-center gap-2">
            <Recycle size={22} className="text-[var(--accent)]" />
            Waste Stream Categories
          </h3>
          <p className="text-sm text-[var(--text-strong)]/50 mt-1">Configure waste stream definitions, color tokens & collection handlers</p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="px-5 py-2.5 bg-[var(--accent)] hover:bg-[var(--accent-dark)] text-white rounded-xl text-sm font-bold flex items-center gap-1.5 shadow-sm cursor-pointer transition-all"
        >
          <Plus size={16} /> Add Waste Type
        </button>
      </div>

      <div className="space-y-3">
        {wasteTypes.map((wt) => (
          <div key={wt.id || wt.code} className="p-4 bg-[var(--background)] rounded-2xl flex items-center justify-between border border-gray-200/60">
            <div className="flex items-center gap-3">
              <span className="h-4 w-4 rounded-full border border-white shadow-xs" style={{ backgroundColor: wt.hexColor || '#10B981' }} />
              <div>
                <p className={`font-extrabold text-sm ${wt.enabled ? 'text-[var(--text-strong)]' : 'text-[var(--text-strong)]/40 line-through'}`}>{wt.name}</p>
                <p className="text-xs text-[var(--text-strong)]/50">{wt.description}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => handleToggleEnabled(wt.id, wt.enabled)}
                className={`text-xs font-bold px-3 py-1 rounded-full border cursor-pointer transition-all ${
                  wt.enabled
                    ? 'text-emerald-700 bg-emerald-100 border-emerald-200 hover:bg-emerald-200'
                    : 'text-gray-500 bg-gray-200 border-gray-300 hover:bg-gray-300'
                }`}
              >
                {wt.enabled ? 'Active' : 'Disabled'}
              </button>
              <button type="button" onClick={() => setEditingType(wt)} className="text-[var(--text-strong)]/40 hover:text-[var(--text-strong)] cursor-pointer p-1.5">
                <Edit2 size={15} />
              </button>
              <button type="button" onClick={() => setPendingDelete(wt)} className="text-[var(--text-strong)]/40 hover:text-rose-600 cursor-pointer p-1.5">
                <Trash2 size={15} />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Add Waste Type Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-50 flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAddModal(false);
          }}
        >
          <div className="bg-white rounded-3xl p-8 w-full max-w-md shadow-2xl border border-white space-y-5 animate-fade-in">
            <div className="flex justify-between items-center border-b border-gray-100 pb-4">
              <h3 className="text-2xl font-black text-[var(--text-strong)]">Add Waste Type</h3>
              <button type="button" onClick={() => setShowAddModal(false)} className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--text-strong)]/10 bg-[var(--text-strong)]/5 text-[var(--text-strong)]/80 shadow-sm transition-colors hover:border-[var(--danger)]/25 hover:bg-[var(--danger)]/10 hover:text-[var(--danger)]" title="Close">
                <X size={18} strokeWidth={2.5} />
              </button>
            </div>

            <form onSubmit={handleAddWasteType} className="space-y-4">
              <div>
                <label className="text-xs font-bold text-[var(--text-strong)]/50 uppercase">Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. E-Waste"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full mt-1.5 p-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-semibold outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-[var(--text-strong)]/50 uppercase">Description</label>
                <input
                  type="text"
                  placeholder="e.g. Batteries, circuit boards"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full mt-1.5 p-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-semibold outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-[var(--text-strong)]/50 uppercase">Badge Color Hex</label>
                <div className="flex items-center gap-2 mt-1.5">
                  <input
                    type="color"
                    value={hexColor}
                    onChange={(e) => setHexColor(e.target.value)}
                    className="w-10 h-10 rounded-lg cursor-pointer border border-gray-200"
                  />
                  <input
                    type="text"
                    value={hexColor}
                    onChange={(e) => setHexColor(e.target.value)}
                    className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-semibold uppercase"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAddModal(false)} className="px-5 py-2.5 bg-gray-100 text-gray-700 font-bold rounded-xl hover:bg-gray-200 cursor-pointer text-sm">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="px-6 py-2.5 bg-[var(--accent)] text-white font-extrabold rounded-xl shadow-md hover:bg-[var(--accent-dark)] cursor-pointer text-sm disabled:opacity-50 disabled:cursor-not-allowed">
                  {saving ? 'Saving...' : 'Save Waste Type'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Waste Type Modal */}
      {editingType && (
        <div
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-50 flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingType(null);
          }}
        >
          <div className="bg-white rounded-3xl p-8 w-full max-w-md shadow-2xl border border-white space-y-5 animate-fade-in">
            <div className="flex justify-between items-center border-b border-gray-100 pb-4">
              <h3 className="text-2xl font-black text-[var(--text-strong)]">Edit Waste Type</h3>
              <button type="button" onClick={() => setEditingType(null)} className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--text-strong)]/10 bg-[var(--text-strong)]/5 text-[var(--text-strong)]/80 shadow-sm transition-colors hover:border-[var(--danger)]/25 hover:bg-[var(--danger)]/10 hover:text-[var(--danger)]" title="Close">
                <X size={18} strokeWidth={2.5} />
              </button>
            </div>

            <form onSubmit={handleSaveEditWasteType} className="space-y-4">
              <div>
                <label className="text-xs font-bold text-[var(--text-strong)]/50 uppercase">Name</label>
                <input
                  type="text"
                  required
                  value={editingType.name}
                  onChange={(e) => setEditingType({ ...editingType, name: e.target.value })}
                  className="w-full mt-1.5 p-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-semibold outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-[var(--text-strong)]/50 uppercase">Description</label>
                <input
                  type="text"
                  value={editingType.description}
                  onChange={(e) => setEditingType({ ...editingType, description: e.target.value })}
                  className="w-full mt-1.5 p-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-semibold outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-[var(--text-strong)]/50 uppercase">Badge Color Hex</label>
                <div className="flex items-center gap-2 mt-1.5">
                  <input
                    type="color"
                    value={editingType.hexColor || '#10B981'}
                    onChange={(e) => setEditingType({ ...editingType, hexColor: e.target.value })}
                    className="w-10 h-10 rounded-lg cursor-pointer border border-gray-200"
                  />
                  <input
                    type="text"
                    value={editingType.hexColor || '#10B981'}
                    onChange={(e) => setEditingType({ ...editingType, hexColor: e.target.value })}
                    className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-semibold uppercase"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditingType(null)} className="px-5 py-2.5 bg-gray-100 text-gray-700 font-bold rounded-xl hover:bg-gray-200 cursor-pointer text-sm">
                  Cancel
                </button>
                <button type="submit" className="px-6 py-2.5 bg-[var(--accent)] text-white font-extrabold rounded-xl shadow-md hover:bg-[var(--accent-dark)] cursor-pointer text-sm">
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open && !deleting) setPendingDelete(null);
        }}
        title="Delete waste type?"
        description={
          pendingDelete
            ? `"${pendingDelete.name}" will be removed from the waste category options for every user. This cannot be undone.`
            : undefined
        }
        confirmLabel={deleting ? 'Deleting...' : 'Delete Waste Type'}
        destructive
        loading={deleting}
        onConfirm={confirmDeleteWasteType}
      />
    </div>
  );
};
