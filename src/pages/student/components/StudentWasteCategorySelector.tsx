import React from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  Clock,
  Info,
  Tag,
  XCircle,
} from 'lucide-react';
import { WasteCategory } from '../../../types';
import { REPORT_MATERIALS } from '../../../utils/materials';
import {
  BinCategory,
  CAT_META,
  CATEGORY_ORDER,
  StationCluster,
} from './submit/binReportUtils';

interface StudentWasteCategorySelectorProps {
  capturedImage: boolean;
  isScatteredDebris: boolean;
  activeStation: StationCluster | null;
  category: WasteCategory;
  onSelectCategory: (cat: WasteCategory, binId?: string | null) => void;
  selectedMaterials: string[];
  setSelectedMaterials: (materials: string[]) => void;
  otherMaterialLabel: string;
  setOtherMaterialLabel: (label: string) => void;
}

const toCanonicalCategory = (category: WasteCategory): BinCategory => {
  if (category === 'ORGANIC') return 'BIODEGRADABLE';
  if (category === 'GENERAL') return 'NON_BIODEGRADABLE';
  return category as BinCategory;
};

export const StudentWasteCategorySelector: React.FC<StudentWasteCategorySelectorProps> = ({
  capturedImage,
  isScatteredDebris,
  activeStation,
  category,
  onSelectCategory,
  selectedMaterials,
  setSelectedMaterials,
  otherMaterialLabel,
  setOtherMaterialLabel,
}) => {
  const selectedCategory = toCanonicalCategory(category);

  return (
    <div className="space-y-3 rounded-2xl border border-[var(--primary)]/10 bg-white p-4 sm:p-5">
      <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-[var(--accent)]/15 text-[var(--accent)]">
            <Tag size={15} />
          </div>
          <h3 className="text-sm font-heading font-bold text-[var(--text-strong)]">
            3. Waste Category
            <span className="ml-1 text-rose-500">*</span>
          </h3>
        </div>
        <span className="w-fit rounded-full bg-[var(--accent)]/10 px-2.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-[var(--accent)]">
          {isScatteredDebris ? 'Required for scattered trash' : 'Required for this bin'}
        </span>
      </div>

      {!capturedImage ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-dashed border-[var(--primary)]/20 bg-[var(--background)]/50 p-3.5">
          <Camera size={16} className="mt-0.5 shrink-0 text-[var(--accent)]" />
          <p className="text-[11px] font-medium leading-relaxed text-[var(--text-strong)]/60">
            Snap or upload your photo evidence first. The category choices unlock after the photo
            step.
          </p>
        </div>
      ) : isScatteredDebris ? (
        <>
          <p className="text-[11px] font-medium leading-relaxed text-[var(--text-strong)]/55">
            Choose the waste stream for the pinned scattered trash. No bin material breakdown is
            needed for scattered debris.
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {CATEGORY_ORDER.map((type) => {
              const meta = CAT_META[type];
              const Icon = meta.Icon;
              const isSelected = selectedCategory === type;

              return (
                <button
                  key={type}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onSelectCategory(type)}
                  className={`flex min-h-[118px] flex-col justify-between rounded-xl border p-3 text-left transition-colors ${
                    isSelected
                      ? 'border-[var(--accent)] bg-[var(--accent)]/10 ring-1 ring-[var(--accent)]/40'
                      : 'border-[var(--primary)]/15 bg-white hover:border-[var(--accent)]/40 hover:bg-[var(--accent)]/5'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className={`flex h-8 w-8 items-center justify-center rounded-xl text-white ${meta.bg}`}>
                      <Icon size={16} />
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[9px] font-black uppercase ${
                        isSelected
                          ? 'bg-[var(--accent)] text-white'
                          : 'bg-gray-100 text-gray-500'
                      }`}
                    >
                      {isSelected ? 'Selected' : 'Choose'}
                    </span>
                  </div>
                  <div className="mt-2">
                    <p className="text-xs font-bold text-[var(--text-strong)]">{meta.label}</p>
                    <p className="mt-0.5 text-[10px] font-medium leading-snug text-[var(--text-strong)]/55">
                      {meta.desc}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </>
      ) : activeStation ? (
        <>
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-[var(--text-strong)]">
              Select the bin stream at {activeStation.locationName}
            </p>
            <span className="shrink-0 rounded-full bg-[var(--accent)]/10 px-2 py-0.5 text-[9px] font-bold text-[var(--accent)]">
              {activeStation.slots.filter((slot) => slot.statusState !== 'NO_BIN').length} stream(s)
            </span>
          </div>

          {activeStation.slots.filter((slot) => slot.statusState !== 'NO_BIN').length === 0 ? (
            <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 text-center text-xs font-semibold text-gray-500">
              No active waste stream bins installed at this location.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {activeStation.slots
                .filter((slot) => slot.statusState !== 'NO_BIN')
                .map((slot) => {
                  const meta = CAT_META[slot.type];
                  const Icon = meta.Icon;
                  const isSelected = selectedCategory === slot.type && slot.isAvailable;

                  return (
                    <button
                      key={slot.type}
                      type="button"
                      disabled={!slot.isAvailable}
                      onClick={() => slot.isAvailable && onSelectCategory(slot.type, slot.bin?.id)}
                      className={`relative flex select-none flex-col justify-between overflow-hidden rounded-xl border p-3 text-left transition-colors ${
                        isSelected
                          ? 'cursor-pointer border-[var(--accent)] bg-[var(--accent)]/10 font-bold ring-1 ring-[var(--accent)]/40'
                          : slot.isAvailable
                            ? 'cursor-pointer border-[var(--primary)]/15 bg-white text-[var(--text-strong)]/70 hover:border-[var(--accent)]/40 hover:bg-[var(--accent)]/5'
                            : 'cursor-not-allowed border-[var(--primary)]/10 bg-[var(--primary)]/[0.03] text-[var(--text-strong)]/40 opacity-70'
                      }`}
                    >
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <div className={`rounded-xl p-2 text-white ${!slot.isAvailable ? 'bg-gray-400' : meta.bg}`}>
                          <Icon size={17} />
                        </div>

                        {slot.statusState === 'UNAVAILABLE' || slot.statusState === 'LIMIT_REACHED' ? (
                          <span className="flex items-center gap-1 rounded-full border border-rose-200 bg-rose-100 px-2 py-0.5 text-[9px] font-black uppercase text-rose-800">
                            <XCircle size={9} /> Unavailable
                          </span>
                        ) : slot.statusState === 'DISPATCHED' ? (
                          <span className="flex items-center gap-1 rounded-full border border-[#FF5722]/30 bg-[#FF5722]/15 px-2 py-0.5 text-[9px] font-black uppercase text-[#FF5722]">
                            <AlertTriangle size={9} /> Pick Up
                          </span>
                        ) : slot.statusState === 'REPORTED_FULL' ? (
                          <span className="flex items-center gap-1 rounded-full border border-amber-200 bg-amber-100 px-2 py-0.5 text-[9px] font-black uppercase text-amber-800">
                            <AlertTriangle size={9} /> Reported Full
                          </span>
                        ) : isSelected ? (
                          <span className="rounded-full bg-[var(--accent)] px-2 py-0.5 text-[9px] font-black uppercase text-white">
                            Selected
                          </span>
                        ) : (
                          <span className="rounded-full border border-[#10B981]/30 bg-[#10B981]/15 px-2 py-0.5 text-[9px] font-bold text-[#10B981]">
                            Available
                          </span>
                        )}
                      </div>

                      <div>
                        <p className={`text-xs font-bold ${isSelected ? 'text-[var(--accent)]' : 'text-[var(--text-strong)]'}`}>
                          {meta.label}
                        </p>
                        <p className="mt-0.5 text-[10px] font-medium leading-snug text-[var(--text-strong)]/60">
                          {meta.desc}
                        </p>
                        <div className="mt-2.5 flex items-center justify-between border-t border-gray-100 pt-2 text-[10px]">
                          <span className="font-semibold text-gray-500">Status:</span>
                          {slot.statusState === 'UNAVAILABLE' || slot.statusState === 'LIMIT_REACHED' ? (
                            <span className="flex items-center gap-1 font-extrabold text-rose-600">
                              <XCircle size={10} /> Unavailable
                            </span>
                          ) : slot.statusState === 'DISPATCHED' ? (
                            <span className="flex items-center gap-1 font-extrabold text-[#FF5722]">
                              <Clock size={10} /> Pending Pick Up
                            </span>
                          ) : slot.statusState === 'REPORTED_FULL' ? (
                            <span className="flex items-center gap-1 font-extrabold text-amber-600">
                              <AlertTriangle size={10} /> Reported Full
                            </span>
                          ) : (
                            <span className="flex items-center gap-1 font-bold text-[var(--accent)]">
                              <Check size={10} /> Available
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
            </div>
          )}

          {activeStation.slots.some(
            (slot) =>
              slot.type === selectedCategory &&
              (slot.statusState === 'REPORTED_FULL' || slot.statusState === 'DISPATCHED'),
          ) && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-600" />
              <div>
                <p className="font-bold text-amber-950">Category already reported full</p>
                <p className="mt-0.5 text-[11px] text-amber-800">
                  The {selectedCategory.replace('_', ' ').toLowerCase()} stream at{' '}
                  {activeStation.locationName} is already pending MRF pickup.
                </p>
              </div>
            </div>
          )}

          {selectedCategory === 'RECYCLABLE' && (
            <div className="rounded-2xl border border-[var(--primary)]/10 bg-[var(--background)]/50 p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-[var(--text-strong)]">
                    What materials are inside this bin?
                  </p>
                  <p className="mt-0.5 text-[10px] font-medium text-[var(--text-strong)]/50">
                    Each material earns its own points; Mixed / Others is 1 point.
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-[var(--accent)]/10 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-[var(--accent)]">
                  {selectedMaterials.length > 0 ? `${selectedMaterials.length} selected` : 'Required'}
                </span>
              </div>
              <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {REPORT_MATERIALS.map((material) => {
                  const checked = selectedMaterials.includes(material.code);
                  return (
                    <button
                      key={material.code}
                      type="button"
                      aria-pressed={checked}
                      onClick={() =>
                        setSelectedMaterials(
                          checked
                            ? selectedMaterials.filter((code) => code !== material.code)
                            : material.code === 'others'
                              ? ['others']
                              : [
                                  ...selectedMaterials.filter((code) => code !== 'others'),
                                  material.code,
                                ],
                        )
                      }
                      className={`flex min-h-[44px] items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-[11.5px] font-bold transition-colors ${
                        checked
                          ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--text-strong)]'
                          : 'border-gray-200 bg-white text-[var(--text-strong)]/70 hover:border-[var(--accent)]/30'
                      }`}
                    >
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                          checked
                            ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                            : 'border-gray-300 bg-white'
                        }`}
                      >
                        {checked && <Check size={10} />}
                      </span>
                      <span className="min-w-0 flex-1">{material.label}</span>
                    </button>
                  );
                })}
              </div>
              {selectedMaterials.includes('others') && (
                <input
                  type="text"
                  maxLength={60}
                  value={otherMaterialLabel}
                  onChange={(e) => setOtherMaterialLabel(e.target.value)}
                  placeholder="Describe the mixed/unlisted material (optional)"
                  className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-[var(--text-strong)] outline-none placeholder:text-gray-300 focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20"
                />
              )}
            </div>
          )}
        </>
      ) : (
        <div className="flex items-start gap-2.5 rounded-xl border border-gray-200 bg-gray-50 p-3.5">
          <Info size={16} className="mt-0.5 shrink-0 text-gray-400" />
          <p className="text-[11px] font-medium leading-relaxed text-[var(--text-strong)]/60">
            Select a bin location or pin scattered trash on the map to see the available waste
            categories.
          </p>
        </div>
      )}
    </div>
  );
};
