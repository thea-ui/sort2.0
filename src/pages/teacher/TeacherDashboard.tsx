import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useMockData } from '../../hooks/useMockData';
import {
  buildPillarMeta,
  type InfrastructurePillar,
} from './components/teacherReportData';

// Sub-components matching StudentDashboard architecture
import { TeacherOverviewTab } from './components/TeacherOverviewTab';
import { TeacherSubmitReportTab } from './components/TeacherSubmitReportTab';
import { TeacherBinMapTab } from './components/TeacherBinMapTab';
import { ReportHistoryTab } from '../student/components/ReportHistoryTab';
import { SubmittedReportDetails } from './components/TeacherSubmitSuccessView';

import { useSystemPresets } from '../../hooks/useSystemPresets';
import { toast } from '../../hooks/useToast';
import { materialLabel } from '../../utils/materials';
import { toDateKey } from '../../utils/dateFormat';

type BinCategory = 'BIODEGRADABLE' | 'NON_BIODEGRADABLE' | 'RECYCLABLE';

function resolveWasteCategory(title: string): BinCategory {
  const t = (title || '').toUpperCase();
  if (t.includes('NON')) return 'NON_BIODEGRADABLE';
  if (t.includes('BIO')) return 'BIODEGRADABLE';
  return 'RECYCLABLE';
}

interface TeacherDashboardProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
}

const OBSERVATION_OPTIONS = [
  'Damaged',
  'Overflowing',
  'Abandoned',
  'Broken',
  'Needs Maintenance',
  'Structural Hazard',
  'Worn / Deteriorated',
  'Other',
];

const mockImages: Record<string, string> = {
  waste:       'https://images.unsplash.com/photo-1611284446314-60a58ac0deb9?auto=format&fit=crop&w=400&q=80',
  furniture:   'https://images.unsplash.com/photo-1581428982868-e410dd047a90?auto=format&fit=crop&w=400&q=80',
  electronics: 'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?auto=format&fit=crop&w=400&q=80',
  fixtures:    'https://images.unsplash.com/photo-1565538810844-1e119ba1888a?auto=format&fit=crop&w=400&q=80',
  equipment:   'https://images.unsplash.com/photo-1504148455328-c376907d081c?auto=format&fit=crop&w=400&q=80',
  other:       'https://images.unsplash.com/photo-1532996122724-e3c354a0b15b?auto=format&fit=crop&w=400&q=80',
};

const STEPS = ['Category & Subject', 'Evidence & Location', 'Review & Submit'];

const MAP_BOUNDS = { minLat: 14.5980, maxLat: 14.6030, minLng: 120.9820, maxLng: 120.9880 };

const coordToPct = (lat: number, lng: number) => ({
  pctX: ((lng - MAP_BOUNDS.minLng) / (MAP_BOUNDS.maxLng - MAP_BOUNDS.minLng)) * 100,
  pctY: ((MAP_BOUNDS.maxLat - lat) / (MAP_BOUNDS.maxLat - MAP_BOUNDS.minLat)) * 100,
});

export const TeacherDashboard: React.FC<TeacherDashboardProps> = ({ activeTab, setActiveTab }) => {
  const {
    currentUser,
    reports,
    bins,
    createReport,
  } = useMockData();

  const { categories, categoriesLoaded } = useSystemPresets();

  const PILLAR_META = useMemo(
    () => buildPillarMeta(categories, categoriesLoaded),
    [categories, categoriesLoaded]
  );

  // Map state
  const [selectedBinId, setSelectedBinId] = useState<string | null>('bin-1');
  const [isPinningMode, setIsPinningMode] = useState(false);
  const [isCustomDebrisPin, setIsCustomDebrisPin] = useState(false);
  const [assignedLocationText, setAssignedLocationText] = useState('Admin and Learning Commons');

  // Report form state
  const [pillarCategory, setPillarCategory] = useState<InfrastructurePillar>('waste');
  const [reportTitle, setReportTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [observation, setObservation] = useState('Damaged');
  const [selectedBuilding, setSelectedBuilding] = useState('');
  const [roomNumber, setRoomNumber] = useState('');
  const [wizardStep, setWizardStep] = useState(1);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [lastSubmittedReport, setLastSubmittedReport] = useState<SubmittedReportDetails | null>(null);
  const captureTimerRef = useRef<number | null>(null);
  const gpsTimerRef = useRef<number | null>(null);
  const submitTimerRef = useRef<number | null>(null);

  // Clear pending timers on unmount so no delayed setState or stale submit
  // closure (which holds the base64 photo) survives navigation.
  useEffect(() => () => {
    if (captureTimerRef.current !== null) clearTimeout(captureTimerRef.current);
    if (gpsTimerRef.current !== null) clearTimeout(gpsTimerRef.current);
    if (submitTimerRef.current !== null) clearTimeout(submitTimerRef.current);
  }, []);

  const handleDismissSubmitSuccess = () => {
    setSubmitSuccess(false);
    // Drop the retained base64 photo as soon as the success view is dismissed.
    setLastSubmittedReport(null);
  };
  const [urgency, setUrgency] = useState<'LOW' | 'MEDIUM' | 'HIGH'>('MEDIUM');
  const [wasteCategory, setWasteCategory] = useState<BinCategory | null>(null);
  const [selectedMaterials, setSelectedMaterials] = useState<string[]>([]);
  const [otherMaterialLabel, setOtherMaterialLabel] = useState('');

  // ── Derived counts ────────────────────────────────────────────────────
  const personalReports = reports.filter(r =>
    r.reporterId === currentUser.id ||
    r.reporterName?.toLowerCase() === currentUser.name?.toLowerCase()
  );

  const myWasteReportsCount = personalReports.filter(r => {
    const d = r.description.toUpperCase();
    return d.includes('[PILLAR: WASTE]') || !d.includes('[PILLAR:');
  }).length;

  const myWasteResolved = personalReports.filter(r => {
    const d = r.description.toUpperCase();
    return (d.includes('[PILLAR: WASTE]') || !d.includes('[PILLAR:')) && r.status === 'RESOLVED';
  }).length;

  const myAssetReportsCount = personalReports.filter(r => {
    const d = r.description.toUpperCase();
    return d.includes('[PILLAR: FURNITURE]') || d.includes('[PILLAR: ELECTRONICS]') ||
           d.includes('[PILLAR: FIXTURES]')  || d.includes('[PILLAR: EQUIPMENT]')   ||
           d.includes('[PILLAR: OTHER]');
  }).length;

  const myAssetResolved = personalReports.filter(r => {
    const d = r.description.toUpperCase();
    return (d.includes('[PILLAR: FURNITURE]') || d.includes('[PILLAR: ELECTRONICS]') ||
            d.includes('[PILLAR: FIXTURES]')  || d.includes('[PILLAR: EQUIPMENT]')   ||
            d.includes('[PILLAR: OTHER]')) && r.status === 'RESOLVED';
  }).length;

  const todayKey = toDateKey(new Date());
  const reportsToday = useMemo(
    () => reports.filter((report) => toDateKey(report.timestamp) === todayKey).length,
    [reports, todayKey]
  );

  // Report the Activity tab should pop open after a Home deep-link.
  const [focusReportId, setFocusReportId] = useState<string | null>(null);
  const handleOpenReport = (reportId?: string | null) => {
    setFocusReportId(reportId ?? null);
    setActiveTab('report-history');
  };
  const handleFocusHandled = React.useCallback(() => setFocusReportId(null), []);

  // ── Handlers ──────────────────────────────────────────────────────────
  const handleCapture = () => {
    setIsCapturing(true);
    captureTimerRef.current = window.setTimeout(() => {
      setCapturedImage(mockImages[pillarCategory] || mockImages.other);
      setIsCapturing(false);
    }, 900);
  };

  const handleGPSDetect = () => {
    setGpsLoading(true);
    gpsTimerRef.current = window.setTimeout(() => {
      const offsets: Record<string, { lat: number; lng: number }> = {
        'Admin and Learning Commons':         { lat: 14.5995, lng: 120.9842 },
        'Grade 8 Academic Wing':              { lat: 14.6012, lng: 120.9856 },
        'Grade 7 Academic Wing':              { lat: 14.5982, lng: 120.9830 },
        'TLE and Livelihood Center':          { lat: 14.6001, lng: 120.9870 },
        'Science and Innovation Center':      { lat: 14.6025, lng: 120.9821 },
      };
      setGpsCoords(offsets[selectedBuilding] || { lat: 14.6000, lng: 120.9850 });
      setGpsLoading(false);
    }, 600);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!isCustomDebrisPin && !selectedBuilding.trim()) {
      toast.error(pillarCategory === 'waste' ? 'Select a bin location on the map before submitting.' : 'Select a room location before submitting.');
      return;
    }
    if (!capturedImage) {
      toast.error('Attach photo evidence before submitting.');
      return;
    }

    const isWasteReport = pillarCategory === 'waste';
    if (isWasteReport && !wasteCategory) {
      toast.error('Select a waste category for this report.');
      return;
    }
    const wasteReportCat: BinCategory = wasteCategory || resolveWasteCategory(reportTitle);
    if (!isCustomDebrisPin && isWasteReport && wasteReportCat === 'RECYCLABLE' && selectedMaterials.length === 0) {
      toast.error('Select at least one material inside the recyclable bin.');
      return;
    }

    setIsSubmitting(true);
    submitTimerRef.current = window.setTimeout(() => {
      const isWaste = pillarCategory === 'waste';
      const reportCat: BinCategory | 'GENERAL' = isWaste ? wasteReportCat : 'GENERAL';
      const materialNames = isWaste && reportCat === 'RECYCLABLE'
        ? selectedMaterials.map((code) => materialLabel(code))
        : [];

      const pillarText   = `[Pillar: ${pillarCategory.toUpperCase()}]`;
      const obsText      = `[Observation: ${observation}]`;
      const pinText      = isCustomDebrisPin ? '[Custom Debris Pin]' : `[Location: ${selectedBuilding}]`;
      const materialsText = materialNames.length > 0 ? `[Materials: ${materialNames.join(', ')}]` : '';
      const formattedDesc = `${pillarText} ${obsText} ${pinText} ${materialsText} ${notes}`.trim();
      const trimmedRoom = roomNumber.trim();
      const trimmedBuilding = selectedBuilding.trim();
      const buildingAndRoom = isCustomDebrisPin
        ? 'Scattered Debris'
        : (trimmedRoom && trimmedRoom !== trimmedBuilding ? `${trimmedBuilding} - ${trimmedRoom}` : trimmedBuilding);
      const categoryLabel = PILLAR_META[pillarCategory]?.label || pillarCategory;
      const titleToUse = reportTitle || (isCustomDebrisPin ? 'Scattered Debris' : (isWaste ? 'Waste Report' : `${categoryLabel} Infrastructure Issue`));

      try {
        createReport({
          title: titleToUse,
          description: formattedDesc,
          category: reportCat,
          urgency: urgency || 'MEDIUM',
          locationName: buildingAndRoom,
          coordinates: gpsCoords || { lat: 14.6000, lng: 120.9850 },
          imageUrl: capturedImage || undefined,
          reportType: isWaste ? 'WASTE' : 'ASSET',
          materials: !isCustomDebrisPin && isWaste && reportCat === 'RECYCLABLE' ? selectedMaterials : [],
          otherMaterialLabel:
            !isCustomDebrisPin && isWaste && reportCat === 'RECYCLABLE' && selectedMaterials.includes('others')
              ? otherMaterialLabel.trim() || null
              : null,
        });
      } catch (err: any) {
        // createReport throws on duplicate/dispatched/unverified-limit guards:
        // report the reason and always release the submit button.
        setIsSubmitting(false);
        toast.error(err?.message || 'Unable to submit this report. Please try again.');
        return;
      }

      const now = new Date();
      const timeStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

      setLastSubmittedReport({
        title: titleToUse,
        category: pillarCategory,
        location: buildingAndRoom,
        urgency: urgency || 'MEDIUM',
        observation: observation || 'Damaged',
        notes: notes || '',
        imageUrl: capturedImage,
        ticketId: `TKT-${Math.floor(100000 + Math.random() * 900000)}`,
        timestamp: timeStr,
      });

      setIsSubmitting(false);
      setSubmitSuccess(true);
      setReportTitle('');
      setNotes('');
      setObservation('Damaged');
      setCapturedImage(null);
      setGpsCoords(null);
      setIsCustomDebrisPin(false);
      setWasteCategory(null);
      setSelectedMaterials([]);
      setOtherMaterialLabel('');
      setPillarCategory('waste');
      setSelectedBuilding('');
      setRoomNumber('');
      setWizardStep(1);
    }, 1200);
  };

  // ── Ledger helpers ────────────────────────────────────────────────────
  const getDisplayStatus = (status: string, title: string) => {
    if (title.toLowerCase().includes('dismissed') || title.toLowerCase().includes('rejected')) return 'Dismissed';
    switch (status) {
      case 'PENDING':    return 'Pending';
      case 'DISPATCHED': return 'Verified';
      case 'COLLECTED':
      case 'RESOLVED':   return 'Resolved';
      case 'DISMISSED':  return 'Dismissed';
      case 'EXPIRED':    return 'Expired';
      default:           return 'Pending';
    }
  };

  const isWasteCategory = pillarCategory === 'waste';

  return (
    <div className="w-full">
      {activeTab === 'overview' && (
        <TeacherOverviewTab
          currentUser={currentUser}
          personalReports={personalReports}
          reportsToday={reportsToday}
          myWasteReportsCount={myWasteReportsCount}
          myWasteResolved={myWasteResolved}
          myAssetReportsCount={myAssetReportsCount}
          myAssetResolved={myAssetResolved}
          setActiveTab={setActiveTab}
          getDisplayStatus={getDisplayStatus}
          onOpenReport={handleOpenReport}
        />
      )}

      {activeTab === 'submit-report' && (
        <TeacherSubmitReportTab
          bins={bins}
          reports={reports}
          pillarCategory={pillarCategory}
          setPillarCategory={setPillarCategory}
          reportTitle={reportTitle}
          setReportTitle={setReportTitle}
          notes={notes}
          setNotes={setNotes}
          observation={observation}
          setObservation={setObservation}
          selectedBuilding={selectedBuilding}
          setSelectedBuilding={setSelectedBuilding}
          roomNumber={roomNumber}
          setRoomNumber={setRoomNumber}
          wizardStep={wizardStep}
          setWizardStep={setWizardStep}
          capturedImage={capturedImage}
          setCapturedImage={setCapturedImage}
          isCapturing={isCapturing}
          handleCapture={handleCapture}
          gpsCoords={gpsCoords}
          setGpsCoords={setGpsCoords}
          gpsLoading={gpsLoading}
          handleGPSDetect={handleGPSDetect}
          isSubmitting={isSubmitting}
          submitSuccess={submitSuccess}
          setSubmitSuccess={handleDismissSubmitSuccess}
          lastSubmittedReport={lastSubmittedReport}
          urgency={urgency}
          setUrgency={setUrgency}
          wasteCategory={wasteCategory}
          setWasteCategory={setWasteCategory}
          selectedMaterials={selectedMaterials}
          setSelectedMaterials={setSelectedMaterials}
          otherMaterialLabel={otherMaterialLabel}
          setOtherMaterialLabel={setOtherMaterialLabel}
          isPinningMode={isPinningMode}
          setIsPinningMode={setIsPinningMode}
          isCustomDebrisPin={isCustomDebrisPin}
          setIsCustomDebrisPin={setIsCustomDebrisPin}
          assignedLocationText={assignedLocationText}
          setAssignedLocationText={setAssignedLocationText}
          handleSubmit={handleSubmit}
          PILLAR_META={PILLAR_META}
          OBSERVATION_OPTIONS={OBSERVATION_OPTIONS}
          STEPS={STEPS}
          isWasteCategory={isWasteCategory}
          MAP_BOUNDS={MAP_BOUNDS}
          coordToPct={coordToPct}
          setActiveTab={setActiveTab}
        />
      )}

      {activeTab === 'bin-map' && (
        <TeacherBinMapTab
          bins={bins}
          reports={reports}
          setActiveTab={setActiveTab}
        />
      )}

      {activeTab === 'report-history' && (
        <ReportHistoryTab
          personalReports={personalReports}
          showPoints={false}
          focusReportId={focusReportId}
          onFocusHandled={handleFocusHandled}
        />
      )}
    </div>
  );
};
