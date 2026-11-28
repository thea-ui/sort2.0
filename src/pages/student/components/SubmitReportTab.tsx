import React, { Fragment, useState, useMemo } from 'react';
import {
  AlertTriangle,
  Send,
  Info,
  Compass,
  MapPin,
  Tag,
  Target,
  X,
  Search,
  Trash2,
  Check,
  XCircle,
  Clock,
  Map as MapIcon,
} from 'lucide-react';
import { User, Bin, SystemSettings, WasteCategory, Report } from '../../../types';
import { REPORT_MATERIALS } from '../../../utils/materials';
import { CampusMapFrame } from '../../../components/map/CampusMapFrame';
import { MapPinPopover } from '../../../components/map/MapPinPopover';
import { StudentSubmitSuccessView } from './StudentSubmitSuccessView';
import { StudentSubmittedReportDetails } from '../StudentDashboard';
import { StudentPhotoEvidence } from './StudentPhotoEvidence';
import { StudentUrgencySelector } from './StudentUrgencySelector';
import { StudentNotesSection } from './StudentNotesSection';
import {
  BinCategory,
  CAT_META,
  StationCluster,
  groupStations,
} from './submit/binReportUtils';
import { activeSuspension, formatSuspensionTime } from '../../../utils/suspension';
import { StudentPageHeader, studentPage } from './ui/StudentPrimitives';

interface SubmitReportTabProps {
  currentUser: User;
  bins: Bin[];
  reports?: Report[];
  settings: SystemSettings;
  setActiveTab?: (tab: string) => void;
  createReport: (params: any) => void;
  reportTitle?: string;
  setReportTitle?: (v: string) => void;
  reportDesc: string;
  setReportDesc: (v: string) => void;
  category: WasteCategory;
  setCategory?: (v: WasteCategory) => void;
  urgency: 'LOW' | 'MEDIUM' | 'HIGH';
  setUrgency: (v: 'LOW' | 'MEDIUM' | 'HIGH') => void;
  locationName: string;
  setLocationName: (v: string) => void;
  isCapturing: boolean;
  handleCapture: () => void;
  capturedImage: string | null;
  setCapturedImage?: (v: string | null) => void;
  handleFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  gpsLoading: boolean;
  gpsCoords: { lat: number; lng: number } | null;
  setGpsCoords: (coords: { lat: number; lng: number } | null) => void;
  isSubmitting: boolean;
  submitSuccess: boolean;
  setSubmitSuccess?: (v: boolean) => void;
  lastSubmittedReport?: StudentSubmittedReportDetails | null;
  binId: string | null;
  setBinId: (v: string | null) => void;
  isScatteredDebris: boolean;
  setIsScatteredDebris: (v: boolean) => void;
  isPinningMode: boolean;
  setIsPinningMode: (v: boolean) => void;
  selectedMaterials: string[];
  setSelectedMaterials: (v: string[]) => void;
  otherMaterialLabel: string;
  setOtherMaterialLabel: (v: string) => void;
  sliderValue: number;
  setSliderValue: (v: number) => void;
  handleSubmit: (e: React.FormEvent) => void;
}

export const SubmitReportTab: React.FC<SubmitReportTabProps> = ({
  currentUser,
  bins,
  reports = [],
  setActiveTab,
  reportTitle,
  setReportTitle,
  reportDesc,
  setReportDesc,
  category = 'RECYCLABLE',
  setCategory,
  urgency,
  setUrgency,
  locationName,
  setLocationName,
  isCapturing,
  handleCapture,
  capturedImage,
  setCapturedImage,
  handleFileChange,
  gpsCoords,
  setGpsCoords,
  isSubmitting,
  submitSuccess,
  setSubmitSuccess,
  lastSubmittedReport,
  setBinId,
  isScatteredDebris,
  setIsScatteredDebris,
  isPinningMode,
  setIsPinningMode,
  selectedMaterials,
  setSelectedMaterials,
  otherMaterialLabel,
  setOtherMaterialLabel,
  handleSubmit
}) => {
  const [searchLocation, setSearchLocation] = useState('');
  const [activePopoverStation, setActivePopoverStation] = useState<string | null>(null);

  const [blueprintUrl, setBlueprintUrl] = useState<string | null>(() => localStorage.getItem('sort_blueprint_url'));

  // Re-evaluate the suspension window so the block lifts without a reload.
  const [nowMs, setNowMs] = useState(() => Date.now());
  const suspendedUntil = activeSuspension(currentUser, new Date(nowMs))?.until ?? null;
  const isSuspended = suspendedUntil !== null;

  React.useEffect(() => {
    if (!isSuspended) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [isSuspended]);

  React.useEffect(() => {
    const handleStorageChange = () => {
      setBlueprintUrl(localStorage.getItem('sort_blueprint_url'));
    };
    window.addEventListener('storage', handleStorageChange);
    window.addEventListener('sort_blueprint_updated', handleStorageChange as EventListener);
    return () => {
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('sort_blueprint_updated', handleStorageChange as EventListener);
    };
  }, []);

  const stations = useMemo(() => groupStations(bins, reports), [bins, reports]);
  const filteredStations = useMemo(
    () => stations.filter(s => s.locationName.toLowerCase().includes(searchLocation.toLowerCase())),
    [stations, searchLocation]
  );

  const activeStation = useMemo(
    () => stations.find(s => s.locationName === locationName),
    [stations, locationName]
  );

  const handleSelectCategoryAndBin = (selectedCat: WasteCategory, targetBinId?: string | null) => {
    setCategory?.(selectedCat);
    // Normalise legacy aliases, then take the label from the single source of
    // truth (CAT_META) so the report title always matches the selected stream.
    const canonical: BinCategory =
      selectedCat === 'ORGANIC' ? 'BIODEGRADABLE'
      : selectedCat === 'GENERAL' ? 'NON_BIODEGRADABLE'
      : (selectedCat as BinCategory);
    const catLabel = CAT_META[canonical]?.label ?? 'Waste Report';
    setReportTitle?.(catLabel);
    // Materials are re-picked per recyclable bin; other streams never carry them.
    setSelectedMaterials([]);
    setOtherMaterialLabel('');

    if (targetBinId) {
      setBinId(targetBinId);
    } else if (activeStation) {
      const slot = activeStation.slots.find(s => s.type === canonical);
      if (slot?.bin) {
        setBinId(slot.bin.id);
      }
    }
  };

  const handleSelectStation = (station: StationCluster, specificBinId?: string | null, binType?: BinCategory) => {
    setLocationName(station.locationName);
    setGpsCoords(station.coordinates);
    setIsScatteredDebris(false);

    const targetType = binType || (category as BinCategory) || 'RECYCLABLE';
    const slot = station.slots.find(s => s.type === targetType && s.bin !== null) || station.slots.find(s => s.bin !== null);
    
    if (specificBinId && binType) {
      handleSelectCategoryAndBin(binType, specificBinId);
    } else if (slot && slot.bin) {
      handleSelectCategoryAndBin(slot.type, slot.bin.id);
    } else {
      setBinId(null);
    }
  };

  const isDuplicateActiveReport = useMemo(() => {
    if (!locationName || !category) return false;
    return (reports || []).some(r =>
      (r.reporterId === currentUser.id || r.reporterName?.toLowerCase() === currentUser.name?.toLowerCase()) &&
      r.locationName.toLowerCase() === locationName.toLowerCase() &&
      r.category === category &&
      (r.status === 'PENDING' || r.status === 'DISPATCHED')
    );
  }, [reports, currentUser, locationName, category]);

  if (submitSuccess) {
    return (
      <StudentSubmitSuccessView
        lastSubmittedReport={lastSubmittedReport}
        category={category}
        reportTitle={reportTitle}
        locationName={locationName}
        urgency={urgency}
        onReset={() => {
          setSubmitSuccess?.(false);
          if (setCapturedImage) setCapturedImage(null);
          setReportTitle?.('');
          setReportDesc('');
          setLocationName('');
          setBinId(null);
          setIsScatteredDebris(false);
          setSelectedMaterials([]);
          setCategory?.('RECYCLABLE');
          setGpsCoords(null);
        }}
        onViewHistory={setActiveTab ? () => {
          setSubmitSuccess?.(false);
          setActiveTab('report-history');
        } : undefined}
      />
    );
  }

  return (
    <div className={studentPage}>
      <StudentPageHeader
        icon={Trash2}
        title="Report campus waste"
        description="Snap photo → tap the map pin → submit. Points are awarded after MRF cleanup."
        meta={
          <span className="hidden shrink-0 items-center gap-1 rounded-full border border-[var(--gold)]/25 bg-[var(--gold)]/10 px-3 py-1 text-[10px] font-bold text-[var(--gold-strong)] sm:inline-flex">
            1st 15 pts · 2nd 10 pts · 3rd 5 pts
          </span>
        }
      />

      {isSuspended && suspendedUntil && (
        <div className="flex items-start gap-3 rounded-xl border border-[var(--danger)]/30 bg-[var(--danger)]/5 p-4 text-xs animate-fade-in">
          <AlertTriangle size={18} className="mt-0.5 shrink-0 text-[var(--danger-strong)]" />
          <div>
            <p className="font-bold text-[var(--danger-strong)]">Account suspended</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--text-strong)]/60">
              Report submission is blocked until{' '}
              <strong>{formatSuspensionTime(suspendedUntil)}</strong>. The suspension lifts
              automatically at that time.
            </p>
          </div>
        </div>
      )}

      {isDuplicateActiveReport && (
        <div className="flex items-start gap-3 rounded-xl border border-[var(--warning)]/30 bg-[var(--warning)]/5 p-4 text-xs animate-fade-in">
          <AlertTriangle size={18} className="mt-0.5 shrink-0 text-[var(--warning-strong)]" />
          <div>
            <p className="font-bold text-[var(--warning-strong)]">You already reported this trash bin</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--text-strong)]/60">
              Only <strong>1 report per specific trash bin</strong> is allowed until MRF staff complete the cleanup. Your existing report is pending MRF action.
            </p>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-4 sm:gap-5 xl:grid-cols-12 xl:items-start">
        <div className="space-y-4 sm:space-y-5 xl:col-span-8">
        <StudentPhotoEvidence
          capturedImage={capturedImage}
          setCapturedImage={setCapturedImage || (() => {})}
          isCapturing={isCapturing}
          handleCapture={handleCapture}
          handleFileChange={handleFileChange}
        />

        <div className="space-y-4 rounded-2xl border border-[var(--primary)]/10 bg-white p-4 sm:p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="h-7 w-7 rounded-xl bg-[var(--accent)]/15 text-[var(--accent)] flex items-center justify-center">
                <MapPin size={15} />
              </div>
              <h3 className="text-sm font-heading font-bold text-[var(--text-strong)]">
                2. Location & Waste Category
                <span className="text-rose-500 ml-1">*</span>
              </h3>
            </div>

            <button
              type="button"
              onClick={() => setIsPinningMode(!isPinningMode)}
              className={`px-3 py-1 text-xs font-bold rounded-full border transition-all flex items-center gap-1.5 cursor-pointer w-fit ${
                isPinningMode
                  ? 'bg-[var(--accent)] border-[var(--accent)] text-white shadow-xs'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
              }`}
            >
              <Compass size={13} className={isPinningMode ? 'animate-spin' : ''} />
              <span>{isPinningMode ? 'Pinning Active (Tap Map)' : 'Pin Scattered Waste'}</span>
            </button>
          </div>

          <div className="relative">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
            <input
              type="text"
              placeholder="Search campus location or building..."
              value={searchLocation}
              onChange={(e) => setSearchLocation(e.target.value)}
              className="w-full rounded-xl border border-[var(--primary)]/15 bg-[var(--background)]/60 py-2.5 pl-9 pr-4 text-base font-medium text-[var(--text-strong)] outline-none transition-colors focus:border-[var(--accent)] focus:bg-white sm:text-sm"
            />
          </div>

          <div className="space-y-2">
            <div className="flex justify-between items-center text-[10px] font-bold text-gray-400 uppercase tracking-wider">
              <span>Interactive Campus Map (Tap Circular Trash Pin)</span>
              {locationName && (
                <span className="text-[var(--accent)] normal-case font-bold truncate max-w-[240px]">
                  Selected: {locationName}
                </span>
              )}
            </div>

            <div
              className={`relative flex h-[clamp(280px,42svh,460px)] w-full items-center justify-center rounded-xl border border-[var(--primary)]/15 bg-[var(--background)]/50 transition-all ${
                isPinningMode ? 'ring-2 ring-[var(--accent)]' : ''
              }`}
            >
              <CampusMapFrame
                blueprintUrl={blueprintUrl}
                contentProps={{
                  onClick: (e) => {
                    if (!isPinningMode) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const clickX = e.clientX - rect.left;
                    const clickY = e.clientY - rect.top;
                    const pctX = clickX / rect.width;
                    const pctY = clickY / rect.height;

                    const minLat = 14.5980, maxLat = 14.6030, minLng = 120.9820, maxLng = 120.9880;
                    const lat = maxLat - pctY * (maxLat - minLat);
                    const lng = minLng + pctX * (maxLng - minLng);

                    setGpsCoords({ lat, lng });
                    setBinId(null);
                    setIsScatteredDebris(true);
                    setLocationName('Scattered Debris');
                    setActivePopoverStation(null);
                  },
                  className: isPinningMode ? 'cursor-crosshair' : 'cursor-default',
                }}
                fallback={(
                  <svg className="absolute inset-0 w-full h-full opacity-50 pointer-events-none" xmlns="http://www.w3.org/2000/svg">
                    <defs>
                      <pattern id="campus-grid-clean" width="28" height="28" patternUnits="userSpaceOnUse">
                        <path d="M 28 0 L 0 0 0 28" fill="none" stroke="#E2E8F0" strokeWidth="1" />
                      </pattern>
                    </defs>
                    <rect width="100%" height="100%" fill="url(#campus-grid-clean)" />
                    <rect x="15%" y="10%" width="20%" height="15%" rx="8" fill="#e2e8f0" stroke="#cbd5e1" strokeWidth="1" />
                    <text x="25%" y="19%" fill="#475569" fontSize="9" fontWeight="bold" textAnchor="middle">Sports Gym</text>

                    <rect x="65%" y="12%" width="22%" height="18%" rx="8" fill="#e2e8f0" stroke="#cbd5e1" strokeWidth="1" />
                    <text x="76%" y="22%" fill="#475569" fontSize="9" fontWeight="bold" textAnchor="middle">Science Hall</text>

                    <circle cx="50%" cy="50%" r="35" fill="#e2e8f0" stroke="#cbd5e1" strokeWidth="1" />
                    <text x="50%" y="51%" fill="#475569" fontSize="9" fontWeight="bold" textAnchor="middle">Quad</text>

                    <rect x="10%" y="70%" width="25%" height="18%" rx="8" fill="#e2e8f0" stroke="#cbd5e1" strokeWidth="1" />
                    <text x="22%" y="81%" fill="#475569" fontSize="9" fontWeight="bold" textAnchor="middle">Chemistry Lab</text>

                    <rect x="60%" y="72%" width="28%" height="18%" rx="8" fill="#e2e8f0" stroke="#cbd5e1" strokeWidth="1" />
                    <text x="74%" y="83%" fill="#475569" fontSize="9" fontWeight="bold" textAnchor="middle">Main Library</text>
                  </svg>
                )}
              >

              <div className="absolute top-2.5 left-2.5 bg-white/95 backdrop-blur-md px-2.5 py-1 rounded-full text-[10px] text-[var(--text-strong)] font-bold border border-gray-200 shadow-xs pointer-events-none flex items-center gap-1 z-10">
                <MapIcon size={12} className="text-[var(--accent)]" />
                <span>Map Pins</span>
              </div>

              {filteredStations.map(station => {
                const minLat = 14.5975, maxLat = 14.6035, minLng = 120.9815, maxLng = 120.9885;
                const rawPctY = ((maxLat - station.coordinates.lat) / (maxLat - minLat)) * 100;
                const rawPctX = ((station.coordinates.lng - minLng) / (maxLng - minLng)) * 100;
                const pctX = station.x ?? Math.max(10, Math.min(90, rawPctX));
                const pctY = station.y ?? Math.max(10, Math.min(90, rawPctY));
                const isSel = locationName === station.locationName;
                const isPopoverOpen = activePopoverStation === station.locationName;
                const hasReportedFull = station.slots.some(s => s.statusState === 'REPORTED_FULL' || s.statusState === 'DISPATCHED');
                const visiblePopoverSlots = station.slots.filter(s => s.statusState !== 'NO_BIN');

                return (
                  <Fragment key={station.locationName}>
                    <div style={{ left: `${pctX}%`, top: `${pctY}%` }} className="absolute">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectStation(station);
                          setActivePopoverStation(isPopoverOpen ? null : station.locationName);
                        }}
                        className={`relative -translate-x-1/2 -translate-y-1/2 h-10 w-10 rounded-full flex items-center justify-center transition-all duration-200 cursor-pointer shadow-md border-2 ${
                          isSel
                            ? 'bg-[var(--accent)] text-white border-white scale-110 ring-4 ring-[var(--accent)]/30 z-20'
                            : hasReportedFull
                            ? 'bg-[#FF5722] text-white border-white hover:scale-105'
                            : 'bg-white text-[var(--text-strong)] border-gray-200 hover:border-[var(--accent)] hover:scale-105'
                        }`}
                        title={`${station.locationName} (${visiblePopoverSlots.length} Streams)`}
                      >
                        <Trash2 size={18} />
                        {hasReportedFull && (
                          <span className="absolute -top-1 -right-1 h-3.5 w-3.5 rounded-full bg-[#FF5722] border-2 border-white animate-pulse shadow-xs" title="Station has bin pending pick up" />
                        )}
                      </button>
                    </div>

                    {isPopoverOpen && (
                      <MapPinPopover
                        x={pctX}
                        y={pctY}
                        width={224}
                        gap={28}
                        className="bg-white/95 backdrop-blur-md rounded-2xl p-3 shadow-2xl border border-gray-200/90 animate-fade-in"
                      >
                        <div className="flex items-center justify-between gap-2 border-b border-gray-100 pb-2 mb-2">
                          <div className="min-w-0">
                            <p className="text-[11px] font-extrabold text-[var(--text-strong)] truncate">{station.locationName}</p>
                            <p className="text-[9px] text-gray-400 font-medium">{visiblePopoverSlots.length} Waste Stream{visiblePopoverSlots.length !== 1 ? 's' : ''}</p>
                          </div>
                          <button type="button" onClick={(e) => { e.stopPropagation(); setActivePopoverStation(null); }} className="shrink-0 text-gray-400 hover:text-gray-600 cursor-pointer" aria-label={`Close ${station.locationName} details`}>
                            <X size={12} />
                          </button>
                        </div>

                        <div className="space-y-1.5">
                          {visiblePopoverSlots.map((slot) => {
                            const meta = CAT_META[slot.type];
                            const Icon = meta.Icon;

                            return (
                              <button
                                key={slot.type}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleSelectStation(station);
                                  if (slot.isAvailable) {
                                    handleSelectCategoryAndBin(slot.type, slot.bin?.id);
                                    setActivePopoverStation(null);
                                  }
                                }}
                                className={`w-full flex items-center justify-between gap-2 p-1.5 rounded-xl transition-all cursor-pointer text-left border ${
                                  category === slot.type
                                    ? 'bg-[var(--accent)]/15 border-[var(--accent)]/40'
                                    : 'hover:bg-gray-50 border-transparent'
                                }`}
                              >
                                <div className="flex min-w-0 items-center gap-2 truncate">
                                  <div className={`h-5 w-5 rounded-lg text-white flex items-center justify-center shrink-0 ${!slot.isAvailable ? 'bg-gray-400' : meta.bg}`}>
                                    <Icon size={11} />
                                  </div>
                                  <span className="text-[10px] font-bold text-[var(--text-strong)] truncate">{meta.label}</span>
                                </div>
                                <span className={`text-[8px] font-black px-2 py-0.5 rounded-md shrink-0 uppercase ${
                                  slot.statusState === 'UNAVAILABLE' || slot.statusState === 'LIMIT_REACHED'
                                    ? 'bg-rose-100 text-rose-800 border border-rose-200'
                                    : slot.statusState === 'NO_BIN'
                                    ? 'bg-gray-200 text-gray-700 border border-gray-300'
                                    : slot.statusState === 'DISPATCHED'
                                    ? 'bg-[#FF5722]/15 text-[#FF5722] border border-[#FF5722]/30'
                                    : 'bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30'
                                }`}>
                                  {slot.statusState === 'UNAVAILABLE' || slot.statusState === 'LIMIT_REACHED'
                                    ? 'Unavailable'
                                    : slot.statusState === 'NO_BIN'
                                    ? 'No Bin'
                                    : slot.statusState === 'DISPATCHED'
                                    ? 'Pending Pick Up'
                                    : 'Available'}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </MapPinPopover>
                    )}
                  </Fragment>
                );
              })}

              {isScatteredDebris && gpsCoords && (
                <div
                  data-testid="scattered-pin"
                  style={{ left: `${((gpsCoords.lng - 120.9820) / 0.0060) * 100}%`, top: `${((14.6030 - gpsCoords.lat) / 0.0050) * 100}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 p-2 rounded-full bg-rose-500 border border-rose-400 text-white shadow-xl animate-bounce z-30 flex items-center justify-center"
                >
                  <MapPin size={16} className="stroke-[2.5]" />
                </div>
              )}
              </CampusMapFrame>
            </div>

            {isPinningMode && (
              <p className="text-xs text-[var(--accent)] font-semibold text-center mt-1 animate-pulse flex items-center justify-center gap-1">
                <Target size={13} />
                <span>Tap anywhere on the map to pin scattered trash!</span>
              </p>
            )}
          </div>

          <div className="space-y-1.5 pt-1">
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Campus Locations</span>
            <div className="grid grid-cols-2 gap-2">
              {filteredStations.map((station) => {
                const isSel = locationName === station.locationName;
                const hasReported = station.slots.some(s => !s.isAvailable);
                return (
                  <button
                    key={station.locationName}
                    type="button"
                    aria-pressed={isSel}
                    aria-label={`${station.locationName}, ${hasReported ? 'bin pending pick up' : 'all bins available'}`}
                    onClick={() => {
                      handleSelectStation(station);
                      setActivePopoverStation(station.locationName);
                    }}
                    className={`flex min-h-[44px] cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-[11.5px] font-bold leading-snug transition-colors ${
                      isSel
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-white shadow-xs'
                        : 'border-gray-200 bg-gray-50 text-[var(--text-strong)]/80 hover:border-[var(--accent)]/30 hover:bg-[var(--accent)]/5'
                    }`}
                  >
                    <span className="line-clamp-2 min-w-0 flex-1">{station.locationName}</span>
                    {hasReported ? (
                      <span className={`h-2 w-2 shrink-0 rounded-full ${isSel ? 'bg-amber-200 animate-pulse' : 'bg-[#FF5722] animate-pulse'}`} aria-hidden="true" />
                    ) : (
                      <span className={`h-2 w-2 shrink-0 rounded-full ${isSel ? 'bg-emerald-200' : 'bg-[#10B981]'}`} aria-hidden="true" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {activeStation && (() => {
            const visibleSlots = activeStation.slots.filter(s => s.statusState !== 'NO_BIN');
            return (
              <div className="mt-4 pt-4 border-t border-gray-100 space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-[var(--text-strong)] flex items-center gap-1.5">
                    <Tag size={14} className="text-[var(--accent)]" />
                    <span>Select Waste Category at {activeStation.locationName}:</span>
                  </p>
                  <span className="text-[10px] font-bold text-[var(--accent)] bg-[var(--accent)]/10 px-2 py-0.5 rounded-full">
                    {visibleSlots.length} Bin Stream{visibleSlots.length !== 1 ? 's' : ''} Configured
                  </span>
                </div>

                {visibleSlots.length === 0 ? (
                  <div className="p-4 bg-gray-50 border border-gray-200 text-gray-500 rounded-2xl text-center text-xs font-semibold">
                    No active waste stream bins installed at this location.
                  </div>
                ) : (
                  <div className={`grid grid-cols-1 ${visibleSlots.length === 1 ? 'sm:grid-cols-1 max-w-sm' : visibleSlots.length === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-3'} gap-3`}>
                    {visibleSlots.map(slot => {
                      const meta = CAT_META[slot.type];
                      const isSelectedCategory = category === slot.type;
                      const Icon = meta.Icon;

                  return (
                    <button
                      key={slot.type}
                      type="button"
                      disabled={!slot.isAvailable}
                      onClick={() => slot.isAvailable && handleSelectCategoryAndBin(slot.type, slot.bin?.id)}
                      className={`relative flex select-none flex-col justify-between overflow-hidden rounded-xl border p-3 text-left transition-colors ${
                        isSelectedCategory && slot.isAvailable
                          ? 'border-[var(--accent)] bg-[var(--accent)]/10 font-bold text-[var(--text-strong)] ring-1 ring-[var(--accent)]/40 cursor-pointer'
                          : slot.isAvailable
                          ? 'border-[var(--primary)]/15 bg-white text-[var(--text-strong)]/70 hover:border-[var(--accent)]/40 hover:bg-[var(--accent)]/5 cursor-pointer'
                          : 'border-[var(--primary)]/10 bg-[var(--primary)]/[0.03] text-[var(--text-strong)]/40 opacity-70 cursor-not-allowed'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className={`p-2 rounded-xl text-white ${!slot.isAvailable ? 'bg-gray-400' : meta.bg}`}>
                          <Icon size={18} />
                        </div>

                        {slot.statusState === 'UNAVAILABLE' || slot.statusState === 'LIMIT_REACHED' ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase flex items-center gap-1 bg-rose-100 text-rose-800 border border-rose-200">
                            <XCircle size={9} /> Unavailable Bin
                          </span>
                        ) : slot.statusState === 'NO_BIN' ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase flex items-center gap-1 bg-gray-200 text-gray-700 border border-gray-300">
                            <Info size={9} /> No Bin at Location
                          </span>
                        ) : slot.statusState === 'DISPATCHED' ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase flex items-center gap-1 bg-[#FF5722]/15 text-[#FF5722] border border-[#FF5722]/30">
                            <AlertTriangle size={9} /> Pending Pick Up
                          </span>
                        ) : slot.statusState === 'REPORTED_FULL' ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase flex items-center gap-1 bg-amber-100 text-amber-800 border border-amber-200">
                            <AlertTriangle size={9} /> Reported Full
                          </span>
                        ) : isSelectedCategory ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase bg-[var(--accent)] text-white">
                            Selected
                          </span>
                        ) : (
                          <span className="px-[var(--accent)] py-0.5 rounded-full text-[9px] font-bold bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30">
                            Available
                          </span>
                        )}
                      </div>

                      <div>
                        <p className={`text-xs font-bold ${isSelectedCategory && slot.isAvailable ? 'text-[var(--accent)]' : 'text-[var(--text-strong)]'}`}>
                          {meta.label}
                        </p>
                        <p className="text-[10px] text-[var(--text-strong)]/60 font-medium mt-0.5 leading-snug">
                          {meta.desc}
                        </p>

                        <div className="mt-2.5 pt-2 border-t border-gray-100 flex items-center justify-between text-[10px]">
                          <span className="font-semibold text-gray-500">Status:</span>
                          {slot.statusState === 'UNAVAILABLE' || slot.statusState === 'LIMIT_REACHED' ? (
                            <span className="font-extrabold text-rose-600 flex items-center gap-1">
                              <XCircle size={10} /> Unavailable Bin
                            </span>
                          ) : slot.statusState === 'NO_BIN' ? (
                            <span className="font-extrabold text-gray-500 flex items-center gap-1">
                              <Info size={10} /> No Bin at Location
                            </span>
                          ) : slot.statusState === 'DISPATCHED' ? (
                            <span className="font-extrabold text-[#FF5722] flex items-center gap-1">
                              <Clock size={10} /> Pending Pick Up
                            </span>
                          ) : slot.statusState === 'REPORTED_FULL' ? (
                            <span className="font-extrabold text-amber-600 flex items-center gap-1">
                              <AlertTriangle size={10} /> Reported Full
                            </span>
                          ) : (
                            <span className="font-bold text-[var(--accent)] flex items-center gap-1">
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

              {activeStation.slots.some(s => s.type === category && (s.statusState === 'REPORTED_FULL' || s.statusState === 'DISPATCHED')) && (
                <div className="p-3 bg-amber-50 border border-amber-200 text-amber-900 rounded-2xl flex items-start gap-2.5 text-xs mt-2">
                  <AlertTriangle size={16} className="text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-amber-950">Notice: Category Already Reported Full</p>
                    <p className="text-[11px] text-amber-800 mt-0.5">
                      The <span className="font-bold">{category}</span> bin at <span className="font-bold">{locationName}</span> has already been reported full by a campus user. MRF staff have been dispatched for collection.
                    </p>
                  </div>
                </div>
              )}

              {category === 'RECYCLABLE' && (
                <div className="rounded-2xl border border-[var(--primary)]/10 bg-[var(--background)]/50 p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-[var(--text-strong)]">What materials are inside this bin?</p>
                      <p className="mt-0.5 text-[10px] font-medium text-[var(--text-strong)]/50">
                        Each material earns its own points; Mixed / Others is 1 point.
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-[var(--accent)]/10 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-[var(--accent)]">
                      {selectedMaterials.length > 0 ? `${selectedMaterials.length} selected` : 'Required'}
                    </span>
                  </div>
                  <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {REPORT_MATERIALS.map(material => {
                      const checked = selectedMaterials.includes(material.code);
                      return (
                        <button
                          key={material.code}
                          type="button"
                          aria-pressed={checked}
                          onClick={() =>
                            setSelectedMaterials(
                              checked
                                ? selectedMaterials.filter(code => code !== material.code)
                                : material.code === 'others'
                                  ? ['others']
                                  : [...selectedMaterials.filter(code => code !== 'others'), material.code],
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
                              checked ? 'border-[var(--accent)] bg-[var(--accent)] text-white' : 'border-gray-300 bg-white'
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
                      onChange={e => setOtherMaterialLabel(e.target.value)}
                      placeholder="Describe the mixed/unlisted material (optional)"
                      className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-[var(--text-strong)] outline-none placeholder:text-gray-300 focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20"
                    />
                  )}
                </div>
              )}
              </div>
            );
          })()}
        </div>
        </div>

        <div className="space-y-4 sm:space-y-5 xl:col-span-4 xl:sticky xl:top-28">
        <StudentUrgencySelector urgency={urgency} setUrgency={setUrgency} />

        <StudentNotesSection reportDesc={reportDesc} setReportDesc={setReportDesc} />

        <div className="space-y-2 rounded-2xl border border-[var(--primary)]/10 bg-white p-4">
          <button
            type="submit"
            disabled={isSubmitting || !capturedImage || !locationName || isDuplicateActiveReport || isSuspended}
            className="w-full py-4 bg-[var(--accent)] hover:bg-[var(--accent-dark)] text-white font-bold text-sm rounded-full shadow-md shadow-[var(--accent)]/25 flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSubmitting ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                <span>Submitting Report...</span>
              </>
            ) : (
              <>
                <Send size={16} />
                <span>
                  {isSuspended
                    ? 'Account Suspended'
                    : isDuplicateActiveReport
                      ? 'Bin Already Reported'
                      : 'Submit Report'}
                </span>
              </>
            )}
          </button>

          {isSuspended ? (
            <p className="text-center text-[11px] text-[var(--danger-strong)] font-bold flex items-center justify-center gap-1">
              <AlertTriangle size={12} />
              <span>You cannot submit reports while your account is suspended.</span>
            </p>
          ) : isDuplicateActiveReport ? (
            <p className="text-center text-[11px] text-amber-700 font-bold flex items-center justify-center gap-1">
              <AlertTriangle size={12} />
              <span>You have already reported this trashbin. Only 1 report per user per bin is allowed.</span>
            </p>
          ) : (!capturedImage || !locationName) ? (
            <p className="text-center text-[11px] text-amber-700 font-medium flex items-center justify-center gap-1">
              <Info size={12} />
              <span>Please attach photo evidence and select a location to submit.</span>
            </p>
          ) : null}

          <p className="text-center text-[11px] font-medium leading-relaxed text-[var(--text-strong)]/45">
            Points are awarded upon MRF final cleanup (1st reporter = 15 pts, 2nd = 10 pts, 3rd = 5 pts).
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--primary)]/10 bg-white p-4">
          <h3 className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[var(--text-strong)]/50">
            What happens next
          </h3>
          <ol className="mt-3 space-y-3">
            {[
              { title: 'Admin verification', desc: 'Campus staff review your photo and location pin.' },
              { title: 'MRF dispatch', desc: 'A collector is assigned to clear the reported bin.' },
              { title: 'Points awarded', desc: 'Eco-points land after the cleanup is completed.' },
            ].map((step, index) => (
              <li key={step.title} className="flex gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent)]/10 text-[10px] font-black text-[var(--accent)]">
                  {index + 1}
                </span>
                <span>
                  <span className="block text-[11px] font-bold text-[var(--text-strong)]">{step.title}</span>
                  <span className="mt-0.5 block text-[10px] font-medium leading-relaxed text-[var(--text-strong)]/50">{step.desc}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
        </div>
      </form>
    </div>
  );
};
