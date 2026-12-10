import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  FilePlus2,
  Lock,
  Paperclip,
  Plus,
  ShieldAlert,
  Sliders,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useErpData } from '../../contexts/ErpDataContext';
import { useLanguage } from '../../i18n/LanguageContext';
import {
  DefectSeverity,
  InspectionMode,
  InspectionOutcome,
  InspectionPlanRecord,
  InspectionResultEntry,
  InspectionStatus,
  QualityAttachment,
  QualityInspectionRecord,
  QualityParameterSpec,
  QualityStage,
  QualityStandardRecord,
} from '../../types';
import {
  computeAqlPlan,
  computeQualityDashboardAnalytics,
  DEFAULT_QUALITY_SETTINGS,
  evaluateAqlOutcome,
  validatePreProductionReadiness,
} from '../../services/qualityEngine';
import { makeDocNumber, nowDisplay } from '../../services/inventoryEngine';
import { hasQualityPermission } from '../../utils/rbac';
import {
  matchesDateRange,
  QualityGlobalFilters,
  QualityScreenId,
  stageLabel,
  statusBadgeClass,
  uploadQualityEvidenceFile,
} from './qualityUiHelpers';

interface InspectionPanelsProps {
  activeScreen: Extract<
    QualityScreenId,
    | 'overview'
    | 'incoming'
    | 'pre_production'
    | 'printing'
    | 'slitting'
    | 'converting'
    | 'final'
    | 'plans'
    | 'results'
  >;
  filters: QualityGlobalFilters;
  onSelectScreen: (screen: QualityScreenId) => void;
  onFeedback: (msg: string, type?: 'success' | 'error') => void;
}

const STAGE_BY_SCREEN: Partial<Record<InspectionPanelsProps['activeScreen'], QualityStage>> = {
  incoming: 'IQC',
  pre_production: 'PRE_PRODUCTION',
  printing: 'PRINTING',
  slitting: 'SLITTING',
  converting: 'CONVERTING',
  final: 'FQC',
};

const DEFAULT_STAGE_MODES: Record<QualityStage, InspectionMode[]> = {
  IQC: ['Incoming', 'Batch'],
  PRE_PRODUCTION: ['PreProdGate'],
  PRINTING: ['FirstPiece', 'Periodic', 'Random', 'Shift'],
  SLITTING: ['FirstPiece', 'Periodic', 'Batch', 'Shift'],
  CONVERTING: ['FirstPiece', 'Periodic', 'Random', 'Shift'],
  IN_PROCESS: ['Periodic', 'Random', 'Shift'],
  FQC: ['FinalAQL', 'Batch'],
};

const DEFAULT_CHECKS_BY_STAGE: Record<QualityStage, Array<{ name: string; target: string; unit?: string; min?: number; max?: number; severity: DefectSeverity }>> = {
  IQC: [
    { name: 'GSM Grammage', target: 'Match PO Spec', unit: 'g/m²', severity: 'Critical' },
    { name: 'Reel / Sheet Width', target: '±2 mm', unit: 'mm', severity: 'Major' },
    { name: 'Cobb Water Absorption', target: '<= 35 g/m²', unit: 'g/m²', max: 35, severity: 'Major' },
    { name: 'Moisture Content', target: '6.0 - 8.5%', unit: '%', min: 6, max: 8.5, severity: 'Major' },
    { name: 'Visual & CoA Verification', target: 'Clean / Free of Tears', severity: 'Minor' },
  ],
  PRE_PRODUCTION: [
    { name: '4-Department Approvals Verified', target: 'CS + Art + Plate + MRP', severity: 'Critical' },
    { name: 'Artwork Colors & Pantones Match', target: 'Signed Spec', severity: 'Critical' },
    { name: 'Plate / Cylinder Repeat Checked', target: 'Verified', severity: 'Major' },
    { name: 'Paper GSM & Bag Dimensions Verified', target: 'Match Job Order', severity: 'Major' },
  ],
  PRINTING: [
    { name: 'Color Delta-E', target: '<= 2.0 dE', unit: 'dE', max: 2.0, severity: 'Major' },
    { name: 'Color Registration Offset', target: '<= 0.5 mm', unit: 'mm', max: 0.5, severity: 'Major' },
    { name: 'Ink Adhesion (Tape Test)', target: 'Pass 100%', severity: 'Critical' },
    { name: 'Barcode & Artwork Scannability', target: 'ISO Grade B+', severity: 'Critical' },
    { name: 'Print Repeat Length', target: 'Match Cylinder', unit: 'mm', severity: 'Major' },
  ],
  SLITTING: [
    { name: 'Slit Reel Width', target: 'Order Width ±1.5 mm', unit: 'mm', severity: 'Critical' },
    { name: 'Edge Cleanliness & Trim', target: 'Zero Burrs / Tears', severity: 'Major' },
    { name: 'Winding Tension Uniformity', target: 'Uniform Core Tightness', severity: 'Major' },
    { name: 'Splice Marking & Count', target: 'Flagged & Recorded', severity: 'Minor' },
  ],
  CONVERTING: [
    { name: 'Bag Width / Length / Gusset', target: '±2 mm', unit: 'mm', severity: 'Major' },
    { name: 'Bottom & Side Seal Strength', target: 'Pass Peel Test', severity: 'Critical' },
    { name: 'Handle Pull Load Test', target: '>= 8 kg', unit: 'kg', min: 8, severity: 'Critical' },
    { name: 'Glue Application Coverage', target: 'Complete Even Bond', severity: 'Major' },
    { name: 'Carton Count & Label Match', target: 'Exact Packing Spec', severity: 'Minor' },
  ],
  IN_PROCESS: [
    { name: 'Dimensional Check', target: 'Within Tolerance', severity: 'Major' },
    { name: 'Seal / Visual Integrity', target: 'Zero Defects', severity: 'Major' },
  ],
  FQC: [
    { name: 'Final Bag Dimensions & Gusset', target: 'Within Spec ±2 mm', unit: 'mm', severity: 'Major' },
    { name: 'Handle Strength & Bottom Seal', target: 'Pass', severity: 'Critical' },
    { name: 'Print & Appearance Audit', target: 'Clean / Zero Smudge', severity: 'Major' },
    { name: 'Carton Labeling, Barcode & Palletizing', target: 'Match Export/Local Spec', severity: 'Major' },
  ],
};

export const QualityInspectionPanels: React.FC<InspectionPanelsProps> = ({
  activeScreen,
  filters,
  onSelectScreen,
  onFeedback,
}) => {
  const { permissions, user } = useAuth();
  const { t, isRTL, formatNumber, translateStatus } = useLanguage();
  const {
    csOrders,
    planningJobs,
    allMachineDefinitions,
    warehouseItems,
    warehouses,
    goodsReceipts,
    paperReels,
    qualityStandards,
    inspectionPlans,
    qualityInspections,
    qualityNonconformances,
    qualityHolds,
    qualityReworkOrders,
    qualityCapas,
    qualityReleases,
    customerComplaints,
    qualitySettings,
    recordQualityInspectionAction,
    transitionQualityInspectionAction,
    saveQualityStandardAction,
    saveInspectionPlanAction,
  } = useErpData();

  const canCreateInspection = hasQualityPermission(permissions, 'create_inspection');
  const canApproveInspection = hasQualityPermission(permissions, 'approve_inspection');
  const canManageSettings = hasQualityPermission(permissions, 'manage_quality_settings');
  const settings = qualitySettings || DEFAULT_QUALITY_SETTINGS;

  // Filtered live records
  const filteredInspections = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    return qualityInspections.filter((i) => {
      if (filters.jobOrderNumber && (i.jobOrderNumber || '') !== filters.jobOrderNumber) return false;
      if (filters.stage !== 'ALL' && i.stage !== filters.stage) return false;
      if (filters.machine && (i.machineName || '') !== filters.machine) return false;
      if (filters.shift && (i.shift || '') !== filters.shift) return false;
      if (!matchesDateRange(i.inspectedAtDisplay, filters.dateFrom, filters.dateTo)) return false;
      if (q) {
        const hay = `${i.inspectionNumber} ${i.jobOrderNumber || ''} ${i.itemName || ''} ${i.supplierName || ''} ${i.machineName || ''} ${i.inspectorName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [qualityInspections, filters]);

  const analytics = useMemo(
    () =>
      computeQualityDashboardAnalytics({
        inspections: filteredInspections,
        ncrs: qualityNonconformances.filter(
          (n) =>
            (!filters.jobOrderNumber || n.jobOrderNumber === filters.jobOrderNumber) &&
            matchesDateRange(n.createdAtDisplay, filters.dateFrom, filters.dateTo)
        ),
        holds: qualityHolds.filter(
          (h) => !filters.jobOrderNumber || h.jobOrderNumber === filters.jobOrderNumber
        ),
        reworkOrders: qualityReworkOrders.filter(
          (r) => !filters.jobOrderNumber || r.jobOrderNumber === filters.jobOrderNumber
        ),
        capas: qualityCapas,
        releases: qualityReleases,
        complaints: customerComplaints,
      }),
    [
      filteredInspections,
      qualityNonconformances,
      qualityHolds,
      qualityReworkOrders,
      qualityCapas,
      qualityReleases,
      customerComplaints,
      filters,
    ]
  );

  // Inspection Capture Form state (used across Screens 2..7)
  const stageForScreen = STAGE_BY_SCREEN[activeScreen] || 'PRINTING';
  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [inspectionMode, setInspectionMode] = useState<InspectionMode>(
    DEFAULT_STAGE_MODES[stageForScreen][0]
  );
  const [jobOrderNumber, setJobOrderNumber] = useState('');
  const [goodsReceiptId, setGoodsReceiptId] = useState('');
  const [reelId, setReelId] = useState('');
  const [itemId, setItemId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [machineName, setMachineName] = useState('');
  const [shift, setShift] = useState<'Shift A' | 'Shift B' | 'Shift C'>('Shift A');
  const [operatorName, setOperatorName] = useState('');
  const [batchNumber, setBatchNumber] = useState('');
  const [qtyLot, setQtyLot] = useState<string>('100');
  const [qtySampled, setQtySampled] = useState<string>('20');
  const [criticalDefects, setCriticalDefects] = useState<string>('0');
  const [majorDefects, setMajorDefects] = useState<string>('0');
  const [minorDefects, setMinorDefects] = useState<string>('0');
  const [manualOutcome, setManualOutcome] = useState<'AUTO_AQL' | InspectionOutcome>('AUTO_AQL');
  const [notes, setNotes] = useState('');
  const [attachments, setAttachments] = useState<QualityAttachment[]>([]);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Measurement checklist rows seeded from selected plan or stage defaults
  const [checkRows, setCheckRows] = useState<
    Array<{
      parameterName: string;
      measuredValue: string;
      numericValue: string;
      specMin?: number;
      specMax?: number;
      passed: boolean;
      severity: DefectSeverity;
      defectQty: string;
    }>
  >(() =>
    DEFAULT_CHECKS_BY_STAGE[stageForScreen].map((c) => ({
      parameterName: c.name,
      measuredValue: c.target,
      numericValue: '',
      specMin: c.min,
      specMax: c.max,
      passed: true,
      severity: c.severity,
      defectQty: '0',
    }))
  );

  // Reset stage-appropriate checklist when screen switches
  React.useEffect(() => {
    const st = STAGE_BY_SCREEN[activeScreen];
    if (!st) return;
    setInspectionMode(DEFAULT_STAGE_MODES[st][0]);
    setSelectedPlanId('');
    setCheckRows(
      DEFAULT_CHECKS_BY_STAGE[st].map((c) => ({
        parameterName: c.name,
        measuredValue: c.target,
        numericValue: '',
        specMin: c.min,
        specMax: c.max,
        passed: true,
        severity: c.severity,
        defectQty: '0',
      }))
    );
  }, [activeScreen]);

  // Apply Inspection Plan parameters when selected
  const handleSelectPlan = (planId: string) => {
    setSelectedPlanId(planId);
    const plan = inspectionPlans.find((p) => p.id === planId);
    if (plan && plan.items.length > 0) {
      setCheckRows(
        plan.items.map((item) => ({
          parameterName: item.parameterName,
          measuredValue: item.targetValue || '',
          numericValue: '',
          specMin: item.minValue,
          specMax: item.maxValue,
          passed: true,
          severity: item.isCritical ? 'Critical' : 'Major',
          defectQty: '0',
        }))
      );
    }
  };

  // Screen 8: Quality Standards & Inspection Plans builder state
  const [stdCode, setStdCode] = useState('');
  const [stdName, setStdName] = useState('');
  const [stdStage, setStdStage] = useState<QualityStage>('IQC');
  const [stdLevel, setStdLevel] = useState<'I' | 'II' | 'III'>(settings.defaultInspectionLevel);
  const [stdAqlCode, setStdAqlCode] = useState('ISO-2859-1');
  const [stdParams, setStdParams] = useState<QualityParameterSpec[]>([
    {
      id: 'P-1',
      parameterCode: 'GSM-01',
      parameterName: 'Paper GSM Weight',
      checkType: 'Numeric',
      targetValue: '80 ±3%',
      minValue: 77.6,
      maxValue: 82.4,
      unit: 'g/m²',
      isCritical: true,
    },
  ]);

  const [planCode, setPlanCode] = useState('');
  const [planName, setPlanName] = useState('');
  const [planStage, setPlanStage] = useState<QualityStage>('FQC');
  const [planStdId, setPlanStdId] = useState('');
  const [planAqlCrit, setPlanAqlCrit] = useState(String(settings.defaultAqlCritical));
  const [planAqlMaj, setPlanAqlMaj] = useState(String(settings.defaultAqlMajor));
  const [planAqlMin, setPlanAqlMin] = useState(String(settings.defaultAqlMinor));
  const [planFreq, setPlanFreq] = useState('Per Lot / Batch');

  // Interactive AQL Calculator preview for Screens 7 & 9
  const liveAqlPlan = useMemo(() => {
    const planObj = inspectionPlans.find((p) => p.id === selectedPlanId);
    return computeAqlPlan(
      Number(qtyLot) || 1,
      planObj?.inspectionLevel || settings.defaultInspectionLevel,
      planObj?.aqlCritical ?? settings.defaultAqlCritical,
      planObj?.aqlMajor ?? settings.defaultAqlMajor,
      planObj?.aqlMinor ?? settings.defaultAqlMinor
    );
  }, [qtyLot, selectedPlanId, inspectionPlans, settings]);

  // Pre-Production Readiness checks across active approved CS Orders (Screen 3)
  const preProdCandidates = useMemo(() => {
    return csOrders
      .filter((o) => !filters.jobOrderNumber || (o.jobOrderNumber || o.id) === filters.jobOrderNumber)
      .slice(0, 60)
      .map((cs) => {
        const jobNo = cs.jobOrderNumber || cs.id;
        const pj = planningJobs.find(
          (j) => j.jobOrderNumber === jobNo || j.salesOrderId === cs.id || j.csOrderId === cs.id
        );
        const readiness = validatePreProductionReadiness({
          jobOrderNumber: jobNo,
          csOrder: cs,
          planningJob: pj,
          qualityHolds,
          inspectionPlans,
          requireFourApprovals: true,
        });
        const existingPreQc = qualityInspections.find(
          (i) => i.stage === 'PRE_PRODUCTION' && i.jobOrderNumber === jobNo
        );
        return { cs, pj, jobNo, readiness, existingPreQc };
      });
  }, [csOrders, planningJobs, qualityHolds, inspectionPlans, qualityInspections, filters.jobOrderNumber]);

  const handleUploadEvidence = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingFile(true);
    try {
      const att = await uploadQualityEvidenceFile(
        file,
        jobOrderNumber || stageForScreen,
        user?.name || user?.email || 'Inspector'
      );
      setAttachments((prev) => [...prev, att]);
      onFeedback(isRTL ? 'تم رفع المرفق بنجاح.' : 'Evidence file attached.', 'success');
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Upload failed', 'error');
    } finally {
      setUploadingFile(false);
      e.target.value = '';
    }
  };

  const handleRecordInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreateInspection) {
      onFeedback(isRTL ? 'ليست لديك صلاحية تسجيل الفحص.' : 'Missing permission to create inspections.', 'error');
      return;
    }

    const lotNum = Number(qtyLot) || 0;
    if (lotNum <= 0) {
      onFeedback(isRTL ? 'كمية اللوط يجب أن تكون أكبر من صفر.' : 'Lot quantity must be greater than zero.', 'error');
      return;
    }

    const sampledNum = Math.min(lotNum, Math.max(1, Number(qtySampled) || liveAqlPlan.sampleSize));
    const critCount = Math.max(0, Number(criticalDefects) || 0);
    const majCount = Math.max(0, Number(majorDefects) || 0);
    const minCount = Math.max(0, Number(minorDefects) || 0);

    const inspId = makeDocNumber('QCI');
    const resultsPayload: InspectionResultEntry[] = checkRows
      .filter((r) => r.parameterName.trim())
      .map((r, idx) => ({
        id: `${inspId}-R${idx + 1}`,
        inspectionId: inspId,
        inspectionNumber: inspId,
        jobOrderNumber: jobOrderNumber || undefined,
        stage: stageForScreen,
        parameterName: r.parameterName.trim(),
        measuredValue: r.measuredValue.trim() || '-',
        numericValue: r.numericValue.trim() !== '' ? Number(r.numericValue) : undefined,
        specMin: r.specMin,
        specMax: r.specMax,
        passed: r.passed,
        severity: r.severity,
        defectQty: Math.max(0, Number(r.defectQty) || 0),
        recordedBy: user?.name || user?.email || 'Inspector',
        recordedAtDisplay: nowDisplay(),
      }));

    const aqlEval = evaluateAqlOutcome({
      aqlPlan: liveAqlPlan,
      criticalDefects: critCount,
      majorDefects: majCount,
      minorDefects: minCount,
      results: resultsPayload,
    });

    const resolvedOutcome: InspectionOutcome =
      manualOutcome === 'AUTO_AQL' ? aqlEval.outcome : manualOutcome;

    const failedDefectSum = resultsPayload.reduce((s, r) => s + (r.passed ? 0 : r.defectQty || 1), 0);
    const rejectedQty =
      resolvedOutcome === 'Rejected'
        ? Math.min(lotNum, Math.max(failedDefectSum, 1))
        : resolvedOutcome === 'Accepted'
        ? 0
        : Math.min(lotNum, failedDefectSum);
    const heldQty = resolvedOutcome === 'On Hold' ? lotNum - rejectedQty : 0;
    const acceptedQty = Math.max(0, lotNum - rejectedQty - heldQty);

    const csOrder = csOrders.find((o) => (o.jobOrderNumber || o.id) === jobOrderNumber);
    const planningJob = planningJobs.find(
      (j) => j.jobOrderNumber === jobOrderNumber || j.salesOrderId === csOrder?.id
    );
    const selectedGrn = goodsReceipts.find((g) => g.id === goodsReceiptId);
    const selectedReel = paperReels.find((r) => r.id === reelId);
    const resolvedItemId = itemId || selectedReel?.itemId || selectedGrn?.lines?.[0]?.itemId;
    const resolvedWhId = warehouseId || selectedReel?.warehouseId || selectedGrn?.warehouseId;
    const warehouseItem = warehouseItems.find((i) => i.id === resolvedItemId);
    const warehouse = warehouses.find((w) => w.id === resolvedWhId);

    setIsSaving(true);
    try {
      const inspectionRecord: QualityInspectionRecord = {
        id: inspId,
        inspectionNumber: inspId,
        stage: stageForScreen,
        inspectionMode,
        inspectionPlanId: selectedPlanId || undefined,
        jobOrderNumber: jobOrderNumber || undefined,
        salesOrderId: csOrder?.id,
        planningJobId: planningJob?.id,
        goodsReceiptId: selectedGrn?.id,
        purchaseOrderNumber: selectedGrn?.purchaseOrderNumber,
        supplierName: selectedGrn?.supplierName || selectedReel?.supplier,
        itemId: warehouseItem?.id,
        itemCode: warehouseItem?.itemCode,
        itemName: warehouseItem?.name,
        warehouseId: warehouse?.id,
        reelId: selectedReel?.id,
        reelNumber: selectedReel?.reelNumber,
        machineName: machineName || planningJob?.machine || undefined,
        shift,
        operatorName: operatorName || undefined,
        batchNumber: batchNumber || undefined,
        qtyLot: lotNum,
        qtySampled: sampledNum,
        qtyAccepted: acceptedQty,
        qtyRejected: rejectedQty,
        qtyHeld: heldQty,
        unit: warehouseItem?.baseUnit || 'PCS',
        aqlCriticalLimit: liveAqlPlan.acceptCritical,
        aqlMajorLimit: liveAqlPlan.acceptMajor,
        aqlMinorLimit: liveAqlPlan.acceptMinor,
        criticalDefects: critCount,
        majorDefects: majCount,
        minorDefects: minCount,
        outcome: resolvedOutcome,
        status:
          resolvedOutcome === 'Accepted'
            ? 'Approved'
            : resolvedOutcome === 'On Hold'
            ? 'On Hold'
            : resolvedOutcome === 'Rejected'
            ? 'Rejected'
            : 'Pending Review',
        results: resultsPayload,
        attachments,
        inspectorName: user?.name || user?.email || 'Inspector',
        notes: notes.trim() || (aqlEval.failedReasons.length ? aqlEval.failedReasons.join('; ') : undefined),
        inspectedAtDisplay: nowDisplay(),
        createdAtMs: Date.now(),
      };

      const res = await recordQualityInspectionAction({
        inspection: inspectionRecord,
        csOrder,
        planningJob,
        warehouseItem,
        warehouse,
        paperReel: selectedReel,
        goodsReceipt: selectedGrn,
      });

      const parts = [
        `${isRTL ? 'تم تسجيل الفحص' : 'Inspection recorded'}: ${res.inspection.inspectionNumber} (${translateStatus(res.inspection.outcome)})`,
      ];
      if (res.autoCreatedNcr) parts.push(`NCR: ${res.autoCreatedNcr.ncrNumber}`);
      if (res.autoCreatedHold) parts.push(`Hold: ${res.autoCreatedHold.holdNumber}`);
      onFeedback(parts.join(' · '), 'success');
      setNotes('');
      setAttachments([]);
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Failed to save inspection', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  // ============================================================================
  // SCREEN 1: Quality Overview Dashboard
  // ============================================================================
  if (activeScreen === 'overview') {
    return (
      <div className="space-y-6">
        {/* Primary KPI Row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs font-semibold text-slate-500">{t('qms.kpi.fpy', 'First Pass Yield (FPY)')}</div>
            <div className="mt-1.5 text-2xl font-bold text-emerald-700 tabular-nums">
              {formatNumber(analytics.firstPassYieldPct, 1)}%
            </div>
            <div className="mt-1 text-xs text-slate-500 tabular-nums">
              {formatNumber(analytics.acceptedInspections, 0)} / {formatNumber(analytics.totalInspections, 0)}{' '}
              {isRTL ? 'فحص مقبول' : 'inspections passed'}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs font-semibold text-slate-500">{t('qms.kpi.defectRate', 'Defect Rate')}</div>
            <div className="mt-1.5 text-2xl font-bold text-rose-700 tabular-nums">
              {formatNumber(analytics.defectRatePct, 2)}%
            </div>
            <div className="mt-1 text-xs text-slate-500 tabular-nums">
              {isRTL ? 'نسبة الرفض:' : 'Reject Rate:'} {formatNumber(analytics.rejectRatePct, 1)}% ·{' '}
              {isRTL ? 'إعادة تشغيل:' : 'Rework:'} {formatNumber(analytics.reworkRatePct, 2)}%
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs font-semibold text-slate-500">{t('qms.kpi.openNcrs', 'Open NCRs')}</div>
            <div className="mt-1.5 text-2xl font-bold text-amber-700 tabular-nums">
              {formatNumber(analytics.openNcrsCount, 0)}
            </div>
            <div className="mt-1 text-xs text-slate-500 tabular-nums">
              {isRTL ? 'حرج:' : 'Critical:'} {formatNumber(analytics.criticalNcrsCount, 0)} ·{' '}
              {isRTL ? 'CAPA متأخرة:' : 'Overdue CAPAs:'} {formatNumber(analytics.overdueCapasCount, 0)}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs font-semibold text-slate-500">{t('qms.kpi.activeHolds', 'Active Quality Holds')}</div>
            <div className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
              {formatNumber(analytics.activeHoldsCount, 0)}
            </div>
            <div className="mt-1 text-xs text-slate-500 tabular-nums">
              {isRTL ? 'إجمالي الكمية المحتجزة:' : 'Held Qty:'} {formatNumber(analytics.heldQtyTotal, 1)} ·{' '}
              {isRTL ? 'إفراجات معلقة:' : 'Pending Releases:'} {formatNumber(analytics.pendingReleasesCount, 0)}
            </div>
          </div>
        </div>

        {/* Stage Yield Breakdown + NCR Aging */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {isRTL ? 'مؤشر الجودة حسب المرحلة الإنتاجية' : 'Stage Quality Breakdown (Real Records)'}
              </h3>
              <button
                type="button"
                onClick={() => onSelectScreen('results')}
                className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer whitespace-nowrap shrink-0"
              >
                {isRTL ? 'عرض سجل النتائج' : 'View Results Log'}
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-4 font-bold">{t('qms.filter.stage', 'Stage')}</th>
                    <th className="py-2.5 px-3 font-bold text-right">{isRTL ? 'إجمالي الفحوص' : 'Total'}</th>
                    <th className="py-2.5 px-3 font-bold text-right">{isRTL ? 'مقبول' : 'Accepted'}</th>
                    <th className="py-2.5 px-3 font-bold text-right">{isRTL ? 'مرفوض' : 'Rejected'}</th>
                    <th className="py-2.5 px-4 font-bold text-right">FPY %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {analytics.stageBreakdown.map((row) => (
                    <tr key={row.stage} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-semibold text-slate-800">{stageLabel(row.stage, isRTL)}</td>
                      <td className="py-2.5 px-3 text-right tabular-nums">{formatNumber(row.total, 0)}</td>
                      <td className="py-2.5 px-3 text-right tabular-nums text-emerald-700 font-semibold">{formatNumber(row.accepted, 0)}</td>
                      <td className="py-2.5 px-3 text-right tabular-nums text-rose-700 font-semibold">{formatNumber(row.rejected, 0)}</td>
                      <td className="py-2.5 px-4 text-right tabular-nums font-bold text-slate-900">
                        {row.total > 0 ? `${formatNumber(row.fpyPct, 1)}%` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">
              {isRTL ? 'أعمار تقارير عدم المطابقة & التنبيهات' : 'NCR Aging & Operational Gates'}
            </h3>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                <div className="text-slate-500">{isRTL ? 'أقل من ٣ أيام' : '< 3 Days'}</div>
                <div className="text-base font-bold text-slate-900 tabular-nums mt-0.5">{analytics.ncrAgingBuckets.lt3Days}</div>
              </div>
              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                <div className="text-slate-500">{isRTL ? '٣ إلى ٧ أيام' : '3–7 Days'}</div>
                <div className="text-base font-bold text-amber-700 tabular-nums mt-0.5">{analytics.ncrAgingBuckets.days3To7}</div>
              </div>
              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                <div className="text-slate-500">{isRTL ? '٧ إلى ١٤ يوماً' : '7–14 Days'}</div>
                <div className="text-base font-bold text-orange-700 tabular-nums mt-0.5">{analytics.ncrAgingBuckets.days7To14}</div>
              </div>
              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                <div className="text-slate-500">{isRTL ? 'أكثر من ١٤ يوماً' : '> 14 Days'}</div>
                <div className="text-base font-bold text-rose-700 tabular-nums mt-0.5">{analytics.ncrAgingBuckets.gt14Days}</div>
              </div>
            </div>

            <div className="border-t border-slate-200 pt-3 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-600">{isRTL ? 'إفراجات الجودة المعتمدة' : 'Approved Quality Releases'}</span>
                <span className="font-bold text-emerald-700 tabular-nums">{analytics.approvedReleasesCount}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">{isRTL ? 'خطط CAPA المفتوحة' : 'Open CAPA Plans'}</span>
                <span className="font-bold text-slate-900 tabular-nums">{analytics.openCapasCount}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">{isRTL ? 'شكاوى العملاء المسجلة' : 'Customer Complaints'}</span>
                <span className="font-bold text-slate-900 tabular-nums">{analytics.totalComplaintsCount}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">{isRTL ? 'نسبة الهالك' : 'Scrap Rate'}</span>
                <span className="font-bold text-rose-700 tabular-nums">{formatNumber(analytics.scrapRatePct, 2)}%</span>
              </div>
            </div>

            <div className="pt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onSelectScreen('incoming')}
                className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                {isRTL ? 'بدء فحص جديد' : 'New Inspection'}
              </button>
              <button
                type="button"
                onClick={() => onSelectScreen('holds')}
                className="px-3 py-1.5 border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                {isRTL ? 'مراجعة الحجر' : 'Review Holds'}
              </button>
            </div>
          </div>
        </div>

        {/* Machine Quality Breakdown & Top Defect Pareto */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 font-bold text-sm text-slate-900">
              {isRTL ? 'ملخص الجودة حسب الماكينة' : 'Machine Quality Performance'}
            </div>
            {analytics.machineBreakdown.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                {isRTL ? 'لا توجد فحوصات مرتبطة بماكينات حتى الآن.' : 'No machine-linked inspections recorded yet.'}
              </div>
            ) : (
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-4 font-bold">{t('qms.filter.machine', 'Machine')}</th>
                    <th className="py-2 px-3 font-bold text-right">{isRTL ? 'الفحوصات' : 'Inspections'}</th>
                    <th className="py-2 px-3 font-bold text-right">{isRTL ? 'المرفوض' : 'Rejected'}</th>
                    <th className="py-2 px-4 font-bold text-right">{isRTL ? 'كمية العيوب' : 'Defect Qty'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {analytics.machineBreakdown.slice(0, 8).map((m) => (
                    <tr key={m.machine}>
                      <td className="py-2 px-4 font-semibold text-slate-800">{m.machine}</td>
                      <td className="py-2 px-3 text-right tabular-nums">{m.total}</td>
                      <td className="py-2 px-3 text-right tabular-nums text-rose-700">{m.rejected}</td>
                      <td className="py-2 px-4 text-right tabular-nums font-bold">{formatNumber(m.defectsQty, 1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 font-bold text-sm text-slate-900">
              {isRTL ? 'أكثر العيوب تكراراً (Pareto من NCR)' : 'Top Defects (Pareto from Real NCRs)'}
            </div>
            {analytics.defectPareto.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                {isRTL ? 'لا توجد تقارير عدم مطابقة مسجلة.' : 'Zero Nonconformance Reports recorded yet.'}
              </div>
            ) : (
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-4 font-bold">{isRTL ? 'نوع العيب' : 'Defect'}</th>
                    <th className="py-2 px-3 font-bold text-right">{isRTL ? 'العدد' : 'Cases'}</th>
                    <th className="py-2 px-3 font-bold text-right">{isRTL ? 'الكمية المتأثرة' : 'Affected Qty'}</th>
                    <th className="py-2 px-4 font-bold text-right">%</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {analytics.defectPareto.slice(0, 8).map((d) => (
                    <tr key={d.defect}>
                      <td className="py-2 px-4 font-semibold text-slate-800">{d.defect}</td>
                      <td className="py-2 px-3 text-right tabular-nums">{d.count}</td>
                      <td className="py-2 px-3 text-right tabular-nums">{formatNumber(d.qty, 1)}</td>
                      <td className="py-2 px-4 text-right tabular-nums font-bold">{d.pct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // SCREEN 8: Quality Standards & Inspection Plans
  // ============================================================================
  if (activeScreen === 'plans') {
    const handleSaveStandard = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!stdCode.trim() || !stdName.trim()) {
        onFeedback(isRTL ? 'يرجى إدخال كود واسم المعيار.' : 'Standard code and name are required.', 'error');
        return;
      }
      const record: QualityStandardRecord = {
        id: stdCode.trim().toUpperCase(),
        standardCode: stdCode.trim().toUpperCase(),
        name: stdName.trim(),
        stage: stdStage,
        aqlCode: stdAqlCode.trim() || 'ISO-2859-1',
        inspectionLevel: stdLevel,
        parameters: stdParams.filter((p) => p.parameterName.trim()),
        version: 1,
        isActive: true,
        createdBy: user?.name || user?.email || 'QA',
        createdAtDisplay: nowDisplay(),
        createdAtMs: Date.now(),
      };
      try {
        await saveQualityStandardAction(record);
        onFeedback(`${isRTL ? 'تم حفظ المعيار' : 'Saved Standard'}: ${record.standardCode}`, 'success');
        setStdCode('');
        setStdName('');
      } catch (err) {
        onFeedback(err instanceof Error ? err.message : 'Failed to save standard', 'error');
      }
    };

    const handleSavePlan = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!planCode.trim() || !planName.trim()) {
        onFeedback(isRTL ? 'يرجى إدخال كود واسم خطة الفحص.' : 'Plan code and name are required.', 'error');
        return;
      }
      const linkedStd = qualityStandards.find((s) => s.id === planStdId);
      const record: InspectionPlanRecord = {
        id: planCode.trim().toUpperCase(),
        planCode: planCode.trim().toUpperCase(),
        name: planName.trim(),
        stage: planStage,
        standardId: linkedStd?.id,
        aqlCritical: Number(planAqlCrit) || 0,
        aqlMajor: Number(planAqlMaj) || 1.5,
        aqlMinor: Number(planAqlMin) || 4.0,
        inspectionLevel: linkedStd?.inspectionLevel || settings.defaultInspectionLevel,
        frequencyLabel: planFreq.trim() || 'Per Lot',
        items:
          linkedStd?.parameters && linkedStd.parameters.length > 0
            ? linkedStd.parameters
            : DEFAULT_CHECKS_BY_STAGE[planStage].map((c, idx) => ({
                id: `CHK-${idx + 1}`,
                parameterCode: `${planStage}-${idx + 1}`,
                parameterName: c.name,
                checkType: 'Visual',
                targetValue: c.target,
                minValue: c.min,
                maxValue: c.max,
                unit: c.unit,
                isCritical: c.severity === 'Critical',
              })),
        isActive: true,
        createdBy: user?.name || user?.email || 'QA',
        createdAtDisplay: nowDisplay(),
        createdAtMs: Date.now(),
      };
      try {
        await saveInspectionPlanAction(record);
        onFeedback(`${isRTL ? 'تم حفظ خطة الفحص' : 'Saved Inspection Plan'}: ${record.planCode}`, 'success');
        setPlanCode('');
        setPlanName('');
      } catch (err) {
        onFeedback(err instanceof Error ? err.message : 'Failed to save plan', 'error');
      }
    };

    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Standard Form */}
          <form onSubmit={handleSaveStandard} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Sliders className="w-4 h-4 text-emerald-600" />
              <span>{isRTL ? 'إنشاء معيار جودة قياسي' : 'Create Quality Standard'}</span>
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                value={stdCode}
                onChange={(e) => setStdCode(e.target.value)}
                placeholder={isRTL ? 'كود المعيار (مثال: QSTD-KRAFT-80)' : 'Standard Code (e.g. QSTD-KRAFT-80)'}
                className="px-3 py-2 border border-slate-200 rounded-lg text-xs"
              />
              <input
                type="text"
                value={stdName}
                onChange={(e) => setStdName(e.target.value)}
                placeholder={isRTL ? 'اسم المواصفة' : 'Standard Name'}
                className="px-3 py-2 border border-slate-200 rounded-lg text-xs"
              />
              <select
                value={stdStage}
                onChange={(e) => setStdStage(e.target.value as QualityStage)}
                className="px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white"
              >
                {(['IQC', 'PRE_PRODUCTION', 'PRINTING', 'SLITTING', 'CONVERTING', 'FQC'] as QualityStage[]).map((st) => (
                  <option key={st} value={st}>{stageLabel(st, isRTL)}</option>
                ))}
              </select>
              <select
                value={stdLevel}
                onChange={(e) => setStdLevel(e.target.value as 'I' | 'II' | 'III')}
                className="px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white"
              >
                <option value="I">ISO 2859-1 Level I</option>
                <option value="II">ISO 2859-1 Level II</option>
                <option value="III">ISO 2859-1 Level III</option>
              </select>
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                <span>{isRTL ? 'بنود المواصفة والحدود' : 'Specification Parameters'}</span>
                <button
                  type="button"
                  onClick={() =>
                    setStdParams((prev) => [
                      ...prev,
                      {
                        id: `P-${prev.length + 1}`,
                        parameterCode: `PRM-${prev.length + 1}`,
                        parameterName: '',
                        checkType: 'Numeric',
                        targetValue: '',
                        unit: '',
                        isCritical: false,
                      },
                    ])
                  }
                  className="text-emerald-700 font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isRTL ? 'إضافة بند' : 'Add Parameter'}</span>
                </button>
              </div>
              {stdParams.map((p, idx) => (
                <div key={p.id} className="grid grid-cols-12 gap-1.5 items-center">
                  <input
                    type="text"
                    value={p.parameterName}
                    onChange={(e) =>
                      setStdParams((prev) => prev.map((x, i) => (i === idx ? { ...x, parameterName: e.target.value } : x)))
                    }
                    placeholder={isRTL ? 'اسم البند' : 'Parameter'}
                    className="col-span-5 px-2 py-1.5 border border-slate-200 rounded text-xs"
                  />
                  <input
                    type="text"
                    value={p.targetValue || ''}
                    onChange={(e) =>
                      setStdParams((prev) => prev.map((x, i) => (i === idx ? { ...x, targetValue: e.target.value } : x)))
                    }
                    placeholder={isRTL ? 'القيمة المستهدفة' : 'Target'}
                    className="col-span-4 px-2 py-1.5 border border-slate-200 rounded text-xs"
                  />
                  <input
                    type="text"
                    value={p.unit || ''}
                    onChange={(e) =>
                      setStdParams((prev) => prev.map((x, i) => (i === idx ? { ...x, unit: e.target.value } : x)))
                    }
                    placeholder="Unit"
                    className="col-span-2 px-2 py-1.5 border border-slate-200 rounded text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setStdParams((prev) => prev.filter((_, i) => i !== idx))}
                    className="col-span-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <button
              type="submit"
              disabled={!canManageSettings}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {isRTL ? 'حفظ المعيار القياسي' : 'Save Quality Standard'}
            </button>
          </form>

          {/* Inspection Plan Form */}
          <form onSubmit={handleSavePlan} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-sky-600" />
              <span>{isRTL ? 'إنشاء خطة فحص AQL' : 'Create Inspection Plan'}</span>
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                value={planCode}
                onChange={(e) => setPlanCode(e.target.value)}
                placeholder={isRTL ? 'كود الخطة (مثال: PLAN-FQC-01)' : 'Plan Code (e.g. PLAN-FQC-01)'}
                className="px-3 py-2 border border-slate-200 rounded-lg text-xs"
              />
              <input
                type="text"
                value={planName}
                onChange={(e) => setPlanName(e.target.value)}
                placeholder={isRTL ? 'اسم الخطة' : 'Plan Name'}
                className="px-3 py-2 border border-slate-200 rounded-lg text-xs"
              />
              <select
                value={planStage}
                onChange={(e) => setPlanStage(e.target.value as QualityStage)}
                className="px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white"
              >
                {(['IQC', 'PRE_PRODUCTION', 'PRINTING', 'SLITTING', 'CONVERTING', 'FQC'] as QualityStage[]).map((st) => (
                  <option key={st} value={st}>{stageLabel(st, isRTL)}</option>
                ))}
              </select>
              <select
                value={planStdId}
                onChange={(e) => setPlanStdId(e.target.value)}
                className="px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white"
              >
                <option value="">{isRTL ? 'اختيار معيار مرجعي (اختياري)' : 'Link Standard (optional)'}</option>
                {qualityStandards.map((s) => (
                  <option key={s.id} value={s.id}>{s.standardCode} — {s.name}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-4 gap-2">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">AQL Critical</label>
                <input type="number" step="0.1" value={planAqlCrit} onChange={(e) => setPlanAqlCrit(e.target.value)} className="w-full px-2.5 py-1.5 border border-slate-200 rounded text-xs" />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">AQL Major</label>
                <input type="number" step="0.1" value={planAqlMaj} onChange={(e) => setPlanAqlMaj(e.target.value)} className="w-full px-2.5 py-1.5 border border-slate-200 rounded text-xs" />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">AQL Minor</label>
                <input type="number" step="0.1" value={planAqlMin} onChange={(e) => setPlanAqlMin(e.target.value)} className="w-full px-2.5 py-1.5 border border-slate-200 rounded text-xs" />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{isRTL ? 'التكرار' : 'Frequency'}</label>
                <input type="text" value={planFreq} onChange={(e) => setPlanFreq(e.target.value)} className="w-full px-2.5 py-1.5 border border-slate-200 rounded text-xs" />
              </div>
            </div>
            <button
              type="submit"
              disabled={!canManageSettings}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {isRTL ? 'حفظ خطة الفحص' : 'Save Inspection Plan'}
            </button>
          </form>
        </div>

        {/* Registered Plans Table */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 font-bold text-sm text-slate-900">
            {isRTL ? 'خطط الفحص المعتمدة' : 'Configured Inspection Plans & Standards'} ({inspectionPlans.length} / {qualityStandards.length})
          </div>
          {inspectionPlans.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              {isRTL ? 'لم يتم تعريف خطط فحص مخصصة بعد — يمكنك إضافة خطة من النموذج أعلاه.' : 'No custom inspection plans configured yet — create one above.'}
            </div>
          ) : (
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2.5 px-4 font-bold">Code</th>
                  <th className="py-2.5 px-3 font-bold">Name</th>
                  <th className="py-2.5 px-3 font-bold">{t('qms.filter.stage', 'Stage')}</th>
                  <th className="py-2.5 px-3 font-bold">AQL (C / Maj / Min)</th>
                  <th className="py-2.5 px-3 font-bold text-right">Parameters</th>
                  <th className="py-2.5 px-4 font-bold">Created By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {inspectionPlans.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 px-4 font-mono font-bold text-slate-900">{p.planCode}</td>
                    <td className="py-2.5 px-3 font-semibold text-slate-800">{p.name}</td>
                    <td className="py-2.5 px-3">{stageLabel(p.stage, isRTL)}</td>
                    <td className="py-2.5 px-3 font-mono tabular-nums">{p.aqlCritical} / {p.aqlMajor} / {p.aqlMinor}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums">{p.items.length}</td>
                    <td className="py-2.5 px-4 text-slate-500">{p.createdBy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    );
  }

  // ============================================================================
  // SCREEN 9: Inspection Results & Evidence Log (+ AQL Calculator)
  // ============================================================================
  if (activeScreen === 'results') {
    return (
      <div className="space-y-5">
        {/* Live ISO 2859-1 AQL Calculator Strip */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs font-bold text-slate-900">
              {isRTL ? 'حاسبة خطة المعاينة ISO 2859-1 AQL المباشرة' : 'ISO 2859-1 AQL Sampling Calculator'}
            </div>
            <div className="text-xs text-slate-500">
              {isRTL ? 'أدخل حجم اللوط لحساب كود العينة وحدود القبول/الرفض' : 'Enter Lot Size to compute Sample Code Letter & Ac/Re limits'}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="flex items-center gap-2">
              <span className="font-semibold text-slate-700">{isRTL ? 'حجم اللوط:' : 'Lot Size:'}</span>
              <input
                type="number"
                min={1}
                value={qtyLot}
                onChange={(e) => setQtyLot(e.target.value)}
                className="w-24 px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono tabular-nums"
              />
            </label>
            <div className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-mono tabular-nums">
              Code <strong>{liveAqlPlan.codeLetter}</strong> · Sample <strong>{liveAqlPlan.sampleSize}</strong> · Ac/Re Crit {liveAqlPlan.acceptCritical}/{liveAqlPlan.rejectCritical} · Maj {liveAqlPlan.acceptMajor}/{liveAqlPlan.rejectMajor} · Min {liveAqlPlan.acceptMinor}/{liveAqlPlan.rejectMinor}
            </div>
          </div>
        </div>

        {/* Full Inspections Table with Status Transitions */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              {isRTL ? 'سجل نتائج الفحص المعتمد' : 'Inspection Results & Audit Trail'} ({filteredInspections.length})
            </h3>
          </div>
          {filteredInspections.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              {t('common.noRecords', 'No matching records found.')}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-4 font-bold">Inspection #</th>
                    <th className="py-2.5 px-3 font-bold">{t('qms.filter.stage', 'Stage')}</th>
                    <th className="py-2.5 px-3 font-bold">{t('common.jobOrder', 'Job Order #')}</th>
                    <th className="py-2.5 px-3 font-bold">{isRTL ? 'الماكينة / المورد' : 'Machine / Supplier'}</th>
                    <th className="py-2.5 px-3 font-bold text-right">{isRTL ? 'اللوط / العينة' : 'Lot / Sample'}</th>
                    <th className="py-2.5 px-3 font-bold">{isRTL ? 'النتيجة' : 'Outcome'}</th>
                    <th className="py-2.5 px-3 font-bold">{t('common.status', 'Status')}</th>
                    <th className="py-2.5 px-3 font-bold">{isRTL ? 'المرفقات' : 'Evidence'}</th>
                    <th className="py-2.5 px-4 font-bold">{t('common.actions', 'Actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredInspections.map((insp) => (
                    <tr key={insp.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono font-bold text-slate-900">{insp.inspectionNumber}</td>
                      <td className="py-2.5 px-3">{stageLabel(insp.stage, isRTL)}</td>
                      <td className="py-2.5 px-3 font-mono">{insp.jobOrderNumber || insp.purchaseOrderNumber || '—'}</td>
                      <td className="py-2.5 px-3 text-slate-600">{insp.machineName || insp.supplierName || '—'}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {formatNumber(insp.qtyLot, 0)} / {formatNumber(insp.qtySampled, 0)}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className={`inline-flex px-2 py-0.5 rounded border text-[11px] font-semibold ${statusBadgeClass(insp.outcome)}`}>
                          {translateStatus(insp.outcome)}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className={`inline-flex px-2 py-0.5 rounded border text-[11px] font-semibold ${statusBadgeClass(insp.status)}`}>
                          {translateStatus(insp.status)}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        {(insp.attachments || []).length > 0 ? (
                          <a
                            href={insp.attachments![0].downloadUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-emerald-700 hover:underline font-semibold"
                          >
                            <Paperclip className="w-3 h-3" />
                            <span>{insp.attachments!.length}</span>
                          </a>
                        ) : (
                          <span className="text-slate-400">0</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4">
                        {canApproveInspection && insp.status !== 'Closed' && (
                          <div className="flex items-center gap-1.5">
                            {insp.status !== 'Approved' && (
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await transitionQualityInspectionAction({
                                      inspection: insp,
                                      nextStatus: 'Approved',
                                      outcome: 'Accepted',
                                    });
                                    onFeedback(`${insp.inspectionNumber} approved.`, 'success');
                                  } catch (err) {
                                    onFeedback(err instanceof Error ? err.message : 'Transition failed', 'error');
                                  }
                                }}
                                className="px-2 py-1 bg-emerald-600 text-white rounded text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                              >
                                {t('common.approve', 'Approve')}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await transitionQualityInspectionAction({
                                    inspection: insp,
                                    nextStatus: 'Closed' as InspectionStatus,
                                  });
                                  onFeedback(`${insp.inspectionNumber} closed.`, 'success');
                                } catch (err) {
                                  onFeedback(err instanceof Error ? err.message : 'Transition failed', 'error');
                                }
                              }}
                              className="px-2 py-1 border border-slate-300 text-slate-700 rounded text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                            >
                              {isRTL ? 'إغلاق' : 'Close'}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ============================================================================
  // SCREENS 2–7: Stage-Specific Quality Gate Inspection Workspaces
  // ============================================================================
  const stageInspections = filteredInspections.filter((i) => i.stage === stageForScreen);
  const selectedJobReadiness =
    activeScreen === 'pre_production' && jobOrderNumber
      ? preProdCandidates.find((c) => c.jobNo === jobOrderNumber)?.readiness
      : null;

  return (
    <div className="space-y-6">
      {/* Screen 3: Pre-Production Readiness Matrix */}
      {activeScreen === 'pre_production' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {isRTL ? 'بوابة جاهزية الجودة قبل بدء التشغيل' : 'Pre-Production Quality Readiness Matrix'}
              </h3>
              <p className="text-xs text-slate-500">
                {isRTL
                  ? 'يتحقق من اكتمال الاعتمادات الأربعة + التصميم + الكليشيه + عدم وجود حجر جودة قبل التشغيل'
                  : 'Verifies 4-Department Approvals, Artwork/Plate specs, and zero active Quality Holds before line start'}
              </p>
            </div>
          </div>
          {preProdCandidates.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              {isRTL ? 'لا توجد أوامر بيع مسجلة.' : 'No Sales Orders available for readiness evaluation.'}
            </div>
          ) : (
            <div className="overflow-x-auto max-h-80 overflow-y-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0">
                  <tr>
                    <th className="py-2.5 px-4 font-bold">{t('common.jobOrder', 'Job Order #')}</th>
                    <th className="py-2.5 px-3 font-bold">{t('common.customer', 'Customer')}</th>
                    <th className="py-2.5 px-3 font-bold">{isRTL ? 'الجاهزية' : 'Readiness Gate'}</th>
                    <th className="py-2.5 px-3 font-bold">{isRTL ? 'فحص ما قبل الإنتاج' : 'Pre-Prod QC'}</th>
                    <th className="py-2.5 px-4 font-bold">{t('common.actions', 'Actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {preProdCandidates.map(({ cs, jobNo, readiness, existingPreQc }) => (
                    <tr key={cs.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono font-bold text-slate-900">{jobNo}</td>
                      <td className="py-2.5 px-3 font-semibold text-slate-800">{cs.clientName || cs.client}</td>
                      <td className="py-2.5 px-3">
                        {readiness.ready ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border bg-emerald-50 text-emerald-800 border-emerald-200 text-[11px] font-semibold">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>{isRTL ? 'جاهز للتشغيل' : 'Ready'}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border bg-rose-50 text-rose-800 border-rose-200 text-[11px] font-semibold">
                            <Lock className="w-3 h-3" />
                            <span>{readiness.blockers[0] || 'Blocked'}</span>
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        {existingPreQc ? (
                          <span className={`inline-flex px-2 py-0.5 rounded border text-[11px] font-semibold ${statusBadgeClass(existingPreQc.outcome)}`}>
                            {existingPreQc.inspectionNumber} ({translateStatus(existingPreQc.outcome)})
                          </span>
                        ) : (
                          <span className="text-slate-400">{isRTL ? 'لم يُسجل' : 'Pending Signoff'}</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4">
                        <button
                          type="button"
                          onClick={() => setJobOrderNumber(jobNo)}
                          className="px-2.5 py-1 border border-slate-300 hover:bg-slate-100 rounded text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                        >
                          {isRTL ? 'تحديد للفحص' : 'Select'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Inspection Capture Form */}
      <form onSubmit={handleRecordInspection} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <FilePlus2 className="w-4 h-4 text-emerald-600" />
              <span>{t('qms.action.recordInspection', 'Record Inspection')} — {stageLabel(stageForScreen, isRTL)}</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {isRTL
                ? 'احتساب ISO 2859-1 تلقائي · عند الرفض يتم إنشاء NCR وحجر مخزني تلقائياً حسب إعدادات المنظومة'
                : 'Auto-computes ISO 2859-1 AQL outcome · On Reject, automatically triggers NCR & Quarantine Hold per QMS rules'}
            </p>
          </div>
          <div className="text-xs font-mono text-slate-600 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-lg tabular-nums">
            AQL Code <strong>{liveAqlPlan.codeLetter}</strong> · Sample <strong>{liveAqlPlan.sampleSize}</strong> (Crit≤{liveAqlPlan.acceptCritical}, Maj≤{liveAqlPlan.acceptMajor}, Min≤{liveAqlPlan.acceptMinor})
          </div>
        </div>

        {selectedJobReadiness && !selectedJobReadiness.ready && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">{isRTL ? 'عوائق ما قبل الإنتاج:' : 'Pre-Production Readiness Blockers:'}</div>
              <div>{selectedJobReadiness.blockers.join(' · ')}</div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              {isRTL ? 'نمط الفحص' : 'Inspection Mode'}
            </label>
            <select
              value={inspectionMode}
              onChange={(e) => setInspectionMode(e.target.value as InspectionMode)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white"
            >
              {DEFAULT_STAGE_MODES[stageForScreen].map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              {isRTL ? 'خطة الفحص (اختياري)' : 'Inspection Plan (Optional)'}
            </label>
            <select
              value={selectedPlanId}
              onChange={(e) => handleSelectPlan(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white"
            >
              <option value="">{isRTL ? 'معايير المرحلة الافتراضية' : 'Stage Default Checklist'}</option>
              {inspectionPlans
                .filter((p) => p.stage === stageForScreen)
                .map((p) => (
                  <option key={p.id} value={p.id}>{p.planCode} — {p.name}</option>
                ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              {t('common.jobOrder', 'Job Order #')}
            </label>
            <select
              value={jobOrderNumber}
              onChange={(e) => setJobOrderNumber(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white"
            >
              <option value="">{isRTL ? '— اختر أمر الشغل —' : '— Select Job Order —'}</option>
              {csOrders.map((o) => {
                const jn = o.jobOrderNumber || o.id;
                return (
                  <option key={o.id} value={jn}>{jn} — {o.clientName || o.client}</option>
                );
              })}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              {t('qms.filter.machine', 'Machine / Line')}
            </label>
            <select
              value={machineName}
              onChange={(e) => setMachineName(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white"
            >
              <option value="">{isRTL ? '— اختر الماكينة —' : '— Select Machine —'}</option>
              {allMachineDefinitions.map((m) => (
                <option key={m.id} value={m.name}>{m.name} ({m.category})</option>
              ))}
            </select>
          </div>

          {activeScreen === 'incoming' && (
            <>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {isRTL ? 'إذن الاستلام GRN' : 'Goods Receipt (GRN)'}
                </label>
                <select
                  value={goodsReceiptId}
                  onChange={(e) => {
                    setGoodsReceiptId(e.target.value);
                    const g = goodsReceipts.find((x) => x.id === e.target.value);
                    if (g) {
                      setWarehouseId(g.warehouseId);
                      if (g.lines?.[0]?.itemId) setItemId(g.lines[0].itemId);
                    }
                  }}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white"
                >
                  <option value="">{isRTL ? '— ربط بـ GRN —' : '— Link GRN —'}</option>
                  {goodsReceipts.map((g) => (
                    <option key={g.id} value={g.id}>{g.receiptNumber} — {g.supplierName}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {isRTL ? 'رول الورق' : 'Paper Reel'}
                </label>
                <select
                  value={reelId}
                  onChange={(e) => setReelId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white"
                >
                  <option value="">{isRTL ? '— رول الورق (اختياري) —' : '— Paper Reel (Optional) —'}</option>
                  {paperReels.map((r) => (
                    <option key={r.id} value={r.id}>{r.reelNumber} ({r.paperType} {r.gsm}gsm)</option>
                  ))}
                </select>
              </div>
            </>
          )}

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              {isRTL ? 'الصنف المخزني' : 'Warehouse Item'}
            </label>
            <select
              value={itemId}
              onChange={(e) => setItemId(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white"
            >
              <option value="">{isRTL ? '— اختر الصنف —' : '— Select Item —'}</option>
              {warehouseItems.map((it) => (
                <option key={it.id} value={it.id}>{it.itemCode} — {it.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              {isRTL ? 'المخزن' : 'Warehouse'}
            </label>
            <select
              value={warehouseId}
              onChange={(e) => setWarehouseId(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white"
            >
              <option value="">{isRTL ? '— اختر المخزن —' : '— Select Warehouse —'}</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>{w.code} — {w.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">{t('qms.filter.shift', 'Shift')}</label>
            <select value={shift} onChange={(e) => setShift(e.target.value as 'Shift A' | 'Shift B' | 'Shift C')} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white">
              <option value="Shift A">Shift A</option>
              <option value="Shift B">Shift B</option>
              <option value="Shift C">Shift C</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">{isRTL ? 'اسم المشغل / الباتش' : 'Operator / Batch #'}</label>
            <div className="grid grid-cols-2 gap-1.5">
              <input type="text" value={operatorName} onChange={(e) => setOperatorName(e.target.value)} placeholder={isRTL ? 'المشغل' : 'Operator'} className="px-2.5 py-2 border border-slate-200 rounded-lg text-xs" />
              <input type="text" value={batchNumber} onChange={(e) => setBatchNumber(e.target.value)} placeholder={isRTL ? 'التشغيلة' : 'Batch'} className="px-2.5 py-2 border border-slate-200 rounded-lg text-xs" />
            </div>
          </div>
        </div>

        {/* Lot & AQL Defect Counters */}
        <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 p-3 bg-slate-50 border border-slate-200 rounded-lg">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">{isRTL ? 'كمية اللوط' : 'Lot Qty'}</label>
            <input type="number" min={1} value={qtyLot} onChange={(e) => setQtyLot(e.target.value)} className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded text-xs font-mono tabular-nums" />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">{isRTL ? 'حجم العينة' : 'Sampled Qty'}</label>
            <input type="number" min={1} value={qtySampled} onChange={(e) => setQtySampled(e.target.value)} className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded text-xs font-mono tabular-nums" />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-rose-700 mb-1">{isRTL ? 'عيوب حرجة' : 'Critical'}</label>
            <input type="number" min={0} value={criticalDefects} onChange={(e) => setCriticalDefects(e.target.value)} className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded text-xs font-mono tabular-nums" />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-amber-700 mb-1">{isRTL ? 'عيوب رئيسية' : 'Major'}</label>
            <input type="number" min={0} value={majorDefects} onChange={(e) => setMajorDefects(e.target.value)} className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded text-xs font-mono tabular-nums" />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">{isRTL ? 'عيوب ثانوية' : 'Minor'}</label>
            <input type="number" min={0} value={minorDefects} onChange={(e) => setMinorDefects(e.target.value)} className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded text-xs font-mono tabular-nums" />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">{isRTL ? 'القرار النهائي' : 'Outcome'}</label>
            <select value={manualOutcome} onChange={(e) => setManualOutcome(e.target.value as 'AUTO_AQL' | InspectionOutcome)} className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded text-xs">
              <option value="AUTO_AQL">{isRTL ? 'تلقائي حسب AQL' : 'Auto (ISO 2859-1 AQL)'}</option>
              <option value="Accepted">{translateStatus('Accepted')}</option>
              <option value="Partially Accepted">{translateStatus('Partially Accepted')}</option>
              <option value="On Hold">{translateStatus('On Hold')}</option>
              <option value="Rejected">{translateStatus('Rejected')}</option>
            </select>
          </div>
        </div>

        {/* Checklist Parameters */}
        <div className="border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs font-bold text-slate-700">
            <span>{isRTL ? 'بنود القياس والفحص الفعلي' : 'Inspection Parameter Measurements'}</span>
            <button
              type="button"
              onClick={() =>
                setCheckRows((prev) => [
                  ...prev,
                  { parameterName: '', measuredValue: '', numericValue: '', passed: true, severity: 'Major', defectQty: '0' },
                ])
              }
              className="text-emerald-700 flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isRTL ? 'إضافة بند' : 'Add Check'}</span>
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {checkRows.map((row, idx) => (
              <div key={idx} className="p-2.5 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center text-xs">
                <input
                  type="text"
                  value={row.parameterName}
                  onChange={(e) => setCheckRows((p) => p.map((x, i) => (i === idx ? { ...x, parameterName: e.target.value } : x)))}
                  placeholder={isRTL ? 'البند' : 'Parameter'}
                  className="sm:col-span-4 px-2.5 py-1.5 border border-slate-200 rounded"
                />
                <input
                  type="text"
                  value={row.measuredValue}
                  onChange={(e) => setCheckRows((p) => p.map((x, i) => (i === idx ? { ...x, measuredValue: e.target.value } : x)))}
                  placeholder={isRTL ? 'القيمة المقاسة' : 'Measured Value'}
                  className="sm:col-span-3 px-2.5 py-1.5 border border-slate-200 rounded"
                />
                <select
                  value={row.severity}
                  onChange={(e) => setCheckRows((p) => p.map((x, i) => (i === idx ? { ...x, severity: e.target.value as DefectSeverity } : x)))}
                  className="sm:col-span-2 px-2 py-1.5 border border-slate-200 rounded bg-white"
                >
                  <option value="Minor">Minor</option>
                  <option value="Major">Major</option>
                  <option value="Critical">Critical</option>
                </select>
                <label className="sm:col-span-2 flex items-center gap-1.5 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={row.passed}
                    onChange={(e) => setCheckRows((p) => p.map((x, i) => (i === idx ? { ...x, passed: e.target.checked } : x)))}
                    className="accent-emerald-600"
                  />
                  <span className={row.passed ? 'text-emerald-700' : 'text-rose-700'}>
                    {row.passed ? (isRTL ? 'مطابق' : 'Pass') : (isRTL ? 'غير مطابق' : 'Fail')}
                  </span>
                </label>
                <input
                  type="number"
                  min={0}
                  value={row.defectQty}
                  onChange={(e) => setCheckRows((p) => p.map((x, i) => (i === idx ? { ...x, defectQty: e.target.value } : x)))}
                  placeholder="Def Qty"
                  className="sm:col-span-1 px-2 py-1.5 border border-slate-200 rounded font-mono tabular-nums"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Notes, Attachment & Submit */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 items-end">
          <div className="lg:col-span-2">
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">{isRTL ? 'ملاحظات الفحص' : 'Inspection Notes'}</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={isRTL ? 'أي ملاحظات ميدانية أو تفاصيل شهادة CoA للمورد...' : 'Field observations, supplier CoA ref, or defect remarks...'}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
            />
          </div>
          <div className="flex items-center justify-end gap-2">
            <label className="px-3 py-2 border border-slate-300 hover:bg-slate-50 rounded-lg text-xs font-semibold text-slate-700 cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0">
              <Paperclip className="w-3.5 h-3.5" />
              <span>{uploadingFile ? '...' : `${isRTL ? 'إرفاق دليل' : 'Attach'} (${attachments.length})`}</span>
              <input type="file" accept=".pdf,.png,.jpg,.jpeg,.svg" onChange={handleUploadEvidence} className="hidden" />
            </label>
            <button
              type="submit"
              disabled={!canCreateInspection || isSaving}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {isSaving ? (isRTL ? 'جاري الحفظ...' : 'Saving...') : t('qms.action.recordInspection', 'Record Inspection')}
            </button>
          </div>
        </div>
      </form>

      {/* Stage Inspections History Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">
            {stageLabel(stageForScreen, isRTL)} — {isRTL ? 'السجلات المسجلة' : 'Recorded Inspections'} ({stageInspections.length})
          </h3>
        </div>
        {stageInspections.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            <AlertTriangle className="w-5 h-5 text-slate-300 mx-auto mb-1.5" />
            {isRTL ? 'لا توجد فحوصات مسجلة لهذه المرحلة حتى الآن.' : 'No inspections recorded for this stage yet.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2.5 px-4 font-bold">Inspection #</th>
                  <th className="py-2.5 px-3 font-bold">Mode</th>
                  <th className="py-2.5 px-3 font-bold">{t('common.jobOrder', 'Job Order #')}</th>
                  <th className="py-2.5 px-3 font-bold text-right">Lot / Acc / Rej</th>
                  <th className="py-2.5 px-3 font-bold">{isRTL ? 'النتيجة' : 'Outcome'}</th>
                  <th className="py-2.5 px-3 font-bold">Inspector</th>
                  <th className="py-2.5 px-4 font-bold">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {stageInspections.map((insp) => (
                  <tr key={insp.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono font-bold text-slate-900">{insp.inspectionNumber}</td>
                    <td className="py-2.5 px-3 text-slate-600">{insp.inspectionMode}</td>
                    <td className="py-2.5 px-3 font-mono">{insp.jobOrderNumber || insp.purchaseOrderNumber || '—'}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {formatNumber(insp.qtyLot, 0)} / <span className="text-emerald-700">{formatNumber(insp.qtyAccepted, 0)}</span> / <span className="text-rose-700">{formatNumber(insp.qtyRejected, 0)}</span>
                    </td>
                    <td className="py-2.5 px-3">
                      <span className={`inline-flex px-2 py-0.5 rounded border text-[11px] font-semibold ${statusBadgeClass(insp.outcome)}`}>
                        {translateStatus(insp.outcome)}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">{insp.inspectorName}</td>
                    <td className="py-2.5 px-4 text-slate-500 font-mono">{insp.inspectedAtDisplay}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
