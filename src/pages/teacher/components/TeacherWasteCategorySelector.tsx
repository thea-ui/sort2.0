import React from 'react';
import {
  AlertTriangle,
  Check,
  Clock,
  Info,
  Tag,
  XCircle,
} from 'lucide-react';
import {
  BinCategory,
  CAT_META,
  CATEGORY_ORDER,
  type StationCluster,
} from './teacherReportData';

interface TeacherWasteCategorySelectorProps {
  isCustomDebrisPin: boolean;
  activeStation: StationCluster | null;
  wasteCategory: BinCategory | null;
  onSelectWasteCategory: (catType: BinCategory, binId?: string | null) => void;
}

const toCanonicalCategory = (category: BinCategory | null): BinCategory | null => {
  if (!category) return null;
  const upper = category.toUpperCase();
  if (upper === 'ORGANIC' || upper === 'BIODEGRADABLE') return 'BIODEGRADABLE';
  if (upper === 'RECYCLABLE') return 'RECYCLABLE';
  return 'NON_BIODEGRADABLE';
};

export const TeacherWasteCategorySelector: React.FC<TeacherWasteCategorySelectorProps> = ({
  isCustomDebrisPin,
  activeStation,
  wasteCategory,
  onSelectWasteCategory,
}) => {
  const selectedCategory = toCanonicalCategory(wasteCategory);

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
          {isCustomDebrisPin ? 'Required for scattered trash' : 'Required for this bin'}
        </span>
      </div>

      {isCustomDebrisPin ? (
        <>
          <p className="text-[11px] font-medium leading-relaxed text-[var(--text-strong)]/55">
            Choose the waste stream for the pinned scattered trash. Material breakdown is not needed
            for scattered debris.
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
                  onClick={() => onSelectWasteCategory(type)}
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
                      onClick={() => slot.isAvailable && onSelectWasteCategory(slot.type, slot.bin?.id)}
                      className={`flex select-none flex-col justify-between rounded-xl border p-3 text-left transition-colors ${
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
