import React, { useState, useEffect, useRef } from 'react';
import { useMockData } from '../../hooks/useMockData';
import { WasteCategory } from '../../types';
import { Scale, Sparkles, Trash2 } from 'lucide-react';
import { downscaleImageFile } from '../../utils/imageDownscale';
import { materialLabel } from '../../utils/materials';
import { activeSuspension, formatSuspensionTime } from '../../utils/suspension';
import { toast } from '../../hooks/useToast';

// Sub-components
import { OverviewTab } from './components/OverviewTab';
import { SubmitReportTab } from './components/SubmitReportTab';
import { BinMapTab } from './components/BinMapTab';
import { ReportHistoryTab } from './components/ReportHistoryTab';
import { GamificationTab } from './components/GamificationTab';

export interface StudentSubmittedReportDetails {
  title: string;
  category: WasteCategory;
  location: string;
  urgency: 'LOW' | 'MEDIUM' | 'HIGH';
  notes?: string;
  imageUrl?: string | null;
  ticketId: string;
  timestamp: string;
}

interface StudentDashboardProps {
  activeTab: string;
  setActiveTab?: (tab: string) => void;
}

const CATEGORY_META: Record<WasteCategory, { label: string; icon: React.ComponentType<any>; color: string; bg: string; border: string }> = {
  RECYCLABLE: { label: 'Recyclable', icon: Scale, color: 'text-[var(--text-strong)]', bg: 'bg-[var(--primary)]/50', border: 'border-[var(--primary)]/25' },
  BIODEGRADABLE: { label: 'Biodegradable', icon: Sparkles, color: 'text-emerald-600', bg: 'bg-emerald-50/50', border: 'border-emerald-100' },
  NON_BIODEGRADABLE: { label: 'Non-Biodegradable', icon: Trash2, color: 'text-slate-700', bg: 'bg-slate-50/50', border: 'border-slate-200' },
  ORGANIC: { label: 'Organic', icon: Sparkles, color: 'text-emerald-600', bg: 'bg-emerald-50/50', border: 'border-emerald-100' },
  GENERAL: { label: 'General', icon: Trash2, color: 'text-zinc-600', bg: 'bg-zinc-50/50', border: 'border-zinc-200' },
};

const URGENCY_META = {
  LOW: { label: 'Low', badge: 'bg-zinc-50 text-zinc-600 border-zinc-200' },
  MEDIUM: { label: 'Medium', badge: 'bg-amber-50 text-amber-700 border-amber-200/60' },
  HIGH: { label: 'High', badge: 'bg-rose-50 text-rose-700 border-rose-200/60' },
};

export const StudentDashboard: React.FC<StudentDashboardProps> = ({ activeTab, setActiveTab }) => {
  const {
    currentUser,
    users,
    reports,
    bins,
    challenges,
    offenses,
    createReport,
    settings
  } = useMockData();

  // Form states
  const [reportTitle, setReportTitle] = useState('');
  const [reportDesc, setReportDesc] = useState('');
  const [category, setCategory] = useState<WasteCategory>('RECYCLABLE');
  const [urgency, setUrgency] = useState<'LOW' | 'MEDIUM' | 'HIGH'>('MEDIUM');
  const [locationName, setLocationName] = useState('');
  const [isCapturing, setIsCapturing] = useState(false);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);

  // Map and subcategory states
  const [binId, setBinId] = useState<string | null>(null);
  const [isScatteredDebris, setIsScatteredDebris] = useState(false);
  const [isPinningMode, setIsPinningMode] = useState(false);
  const [selectedMaterials, setSelectedMaterials] = useState<string[]>([]);
  const [otherMaterialLabel, setOtherMaterialLabel] = useState('');
  const [sliderValue, setSliderValue] = useState(2);

  // Filter personal reports
  const personalReports = reports.filter(r =>
    r.reporterId === currentUser?.id ||
    r.reporterName?.toLowerCase() === currentUser?.name?.toLowerCase()
  );

  // Report the Activity tab should pop open after a Home deep-link.
  const [focusReportId, setFocusReportId] = useState<string | null>(null);
  const handleOpenReport = (reportId?: string | null) => {
    setFocusReportId(reportId ?? null);
    setActiveTab?.('report-history');
  };
  const handleFocusHandled = React.useCallback(() => setFocusReportId(null), []);

  const mockImages: Record<WasteCategory, string> = {
    RECYCLABLE: 'https://images.unsplash.com/photo-1532996122724-e3c354a0b15b?auto=format&fit=crop&w=400&q=80',
    BIODEGRADABLE: 'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=400&q=80',
    NON_BIODEGRADABLE: 'https://images.unsplash.com/photo-1611284446314-60a58ac0deb9?auto=format&fit=crop&w=400&q=80',
    ORGANIC: 'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=400&q=80',
    GENERAL: 'https://images.unsplash.com/photo-1611284446314-60a58ac0deb9?auto=format&fit=crop&w=400&q=80',
  };

  const handleCapture = () => {
    setIsCapturing(true);
    captureTimerRef.current = window.setTimeout(() => {
      setCapturedImage(mockImages[category] || mockImages.RECYCLABLE);
      setIsCapturing(false);
    }, 1000);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // Phone photos are 4-8 MB; compress before they reach the report payload
      // (localStorage cache, JSON API body, server column) to avoid quota bailouts.
      downscaleImageFile(file, 1600)
        .then(setCapturedImage)
        .catch(() => {
          const reader = new FileReader();
          reader.onload = (uploadEvent) => {
            setCapturedImage(uploadEvent.target?.result as string);
          };
          reader.readAsDataURL(file);
        });
    }
  };

  const [lastSubmittedReport, setLastSubmittedReport] = useState<StudentSubmittedReportDetails | null>(null);
  const captureTimerRef = useRef<number | null>(null);
  const submitTimerRef = useRef<number | null>(null);

  // Clear pending timers on unmount so no delayed setState or stale submit
  // closure (which holds the base64 photo) survives navigation.
  useEffect(() => () => {
    if (captureTimerRef.current !== null) clearTimeout(captureTimerRef.current);
    if (submitTimerRef.current !== null) clearTimeout(submitTimerRef.current);
  }, []);

  const handleDismissSubmitSuccess = () => {
    setSubmitSuccess(false);
    // Drop the retained base64 photo as soon as the success view is dismissed.
    setLastSubmittedReport(null);
  };

  // A suspension issued mid-session rejects the in-flight optimistic report;
  // take the success view back down so the student sees the block instead.
  useEffect(() => {
    const handleAccountSuspended = () => {
      setSubmitSuccess(false);
      setLastSubmittedReport(null);
    };
    window.addEventListener('sort_account_suspended', handleAccountSuspended);
    return () => window.removeEventListener('sort_account_suspended', handleAccountSuspended);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const suspension = activeSuspension(currentUser);
    if (suspension) {
      toast.error(
        `Your account is suspended until ${formatSuspensionTime(suspension.until)}. You cannot submit reports until then.`
      );
      return;
    }

    if (!locationName) {
      toast.error('Select a bin location on the map before submitting.');
      return;
    }
    if (!capturedImage) {
      toast.error('Attach photo evidence before submitting.');
      return;
    }
    if (!isScatteredDebris && category === 'RECYCLABLE' && selectedMaterials.length === 0) {
      toast.error('Select at least one material inside the recyclable bin.');
      return;
    }


    setIsSubmitting(true);
    submitTimerRef.current = window.setTimeout(() => {
      const materialNames = selectedMaterials.map(m => materialLabel(m));
      const subcategoriesText = materialNames.length > 0
        ? `[Materials: ${materialNames.join(', ')}]`
        : '';
      const associatedBinText = binId ? `[Associated Bin ID: ${binId}]` : isScatteredDebris ? '[Scattered Debris Pin]' : `[Location: ${locationName}]`;
      const formattedDesc = `${associatedBinText} ${subcategoriesText} ${reportDesc}`.trim();
      const locToUse = isScatteredDebris ? 'Scattered Debris' : (locationName || 'Campus Station');
      const titleToUse = reportTitle || (isScatteredDebris ? 'Scattered Debris' : `Waste Report at ${locToUse}`);

      try {
        createReport({
          title: titleToUse,
          description: formattedDesc,
          category: category,
          urgency,
          locationName: locToUse,
          coordinates: gpsCoords || { lat: 14.6000, lng: 120.9850 },
          imageUrl: capturedImage || undefined,
          isScatteredDebris: isScatteredDebris,
          reportType: 'WASTE',
          materials: !isScatteredDebris && category === 'RECYCLABLE' ? selectedMaterials : [],
          otherMaterialLabel:
            !isScatteredDebris && category === 'RECYCLABLE' && selectedMaterials.includes('others')
              ? otherMaterialLabel.trim() || null
              : null,
        });
      } catch (err: any) {
        // The duplicate / 3-unverified / dispatched-bin guards throw: surface
        // the reason and release the submit button instead of hanging forever.
        setIsSubmitting(false);
        toast.error(err?.message || 'Unable to submit this report. Please check the bin and try again.');
        return;
      }

      const now = new Date();
      const timeStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

      setLastSubmittedReport({
        title: titleToUse,
        category: category,
        location: locToUse,
        urgency: urgency || 'MEDIUM',
        notes: reportDesc || '',
        imageUrl: capturedImage,
        ticketId: `TKT-${Math.floor(100000 + Math.random() * 900000)}`,
        timestamp: timeStr,
      });

      setIsSubmitting(false);
      setSubmitSuccess(true);
      
      // Reset Form State
      setReportTitle('');
      setReportDesc('');
      setCapturedImage(null);
      setGpsCoords(null);
      setBinId(null);
      setIsScatteredDebris(false);
      setSelectedMaterials([]);
      setOtherMaterialLabel('');
      setSliderValue(2);
      setUrgency('MEDIUM');
      setCategory('RECYCLABLE');
      setLocationName('');
    }, 1200);
  };

  if (!settings) return null;

  return (
    <div className="w-full">
      {activeTab === 'overview' && (
        <OverviewTab 
          currentUser={currentUser} 
          reports={reports} 
          offenses={offenses}
          settings={settings}
          setActiveTab={setActiveTab} 
          onOpenOffense={handleOpenReport}
          onOpenReport={handleOpenReport}
        />
      )}

      {activeTab === 'submit-report' && (
        <SubmitReportTab
          currentUser={currentUser}
          bins={bins}
          reports={reports}
          settings={settings}
          setActiveTab={setActiveTab}
          createReport={createReport}
          reportTitle={reportTitle}
          setReportTitle={setReportTitle}
          reportDesc={reportDesc}
          setReportDesc={setReportDesc}
          category={category}
          setCategory={setCategory}
          urgency={urgency}
          setUrgency={setUrgency}
          locationName={locationName}
          setLocationName={setLocationName}
          isCapturing={isCapturing}
          handleCapture={handleCapture}
          capturedImage={capturedImage}
          setCapturedImage={setCapturedImage}
          handleFileChange={handleFileChange}
          gpsLoading={false}
          gpsCoords={gpsCoords}
          setGpsCoords={setGpsCoords}
          isSubmitting={isSubmitting}
          submitSuccess={submitSuccess}
          setSubmitSuccess={handleDismissSubmitSuccess}
          lastSubmittedReport={lastSubmittedReport}
          binId={binId}
          setBinId={setBinId}
          isScatteredDebris={isScatteredDebris}
          setIsScatteredDebris={setIsScatteredDebris}
          isPinningMode={isPinningMode}
          setIsPinningMode={setIsPinningMode}
          selectedMaterials={selectedMaterials}
          setSelectedMaterials={setSelectedMaterials}
          otherMaterialLabel={otherMaterialLabel}
          setOtherMaterialLabel={setOtherMaterialLabel}
          sliderValue={sliderValue}
          setSliderValue={setSliderValue}
          handleSubmit={handleSubmit}
        />
      )}

      {activeTab === 'bin-map' && (
        <BinMapTab
          bins={bins}
          reports={reports}
          setActiveTab={setActiveTab || (() => {})}
          setBinId={setBinId}
          setLocationName={setLocationName}
        />
      )}

      {activeTab === 'report-history' && (
        <ReportHistoryTab
          personalReports={personalReports}
          offenses={offenses}
          settings={settings}
          CATEGORY_META={CATEGORY_META}
          URGENCY_META={URGENCY_META}
          focusReportId={focusReportId}
          onFocusHandled={handleFocusHandled}
        />
      )}

      {activeTab === 'gamification' && (
        <GamificationTab
          currentUser={currentUser}
          users={users}
          reports={reports}
          challenges={challenges}
          settings={settings}
        />
      )}
    </div>
  );
};
