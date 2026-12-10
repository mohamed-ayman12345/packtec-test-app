import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  Plus,
  Printer,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useErpData } from '../../contexts/ErpDataContext';
import { useLanguage } from '../../i18n/LanguageContext';
import {
  CapaActionItem,
  CapaStatus,
  DefectCategoryRecord,
  DefectSeverity,
  DispositionType,
  NcrStatus,
  QualityCapaRecord,
  QualityNcrRecord,
  QualityStage,
} from '../../types';
import { detectOverdueCapas } from '../../services/qualityEngine';
import { makeDocNumber, nowDisplay } from '../../services/inventoryEngine';
import { hasQualityPermission } from '../../utils/rbac';
import {
  matchesDateRange,
  QualityGlobalFilters,
  QualityScreenId,
  stageLabel,
  statusBadgeClass,
} from './qualityUiHelpers';

interface NcrCapaPanelsProps {
  activeScreen: Extract<QualityScreenId, 'defects' | 'ncr' | 'capa'>;
  filters: QualityGlobalFilters;
  onFeedback: (msg: string, type?: 'success' | 'error') => void;
}

export const QualityNcrCapaPanels: React.FC<NcrCapaPanelsProps> = ({
  activeScreen,
  filters,
  onFeedback,
}) => {
  const { permissions, user } = useAuth();
  const { t, isRTL, formatNumber, translateStatus } = useLanguage();
  const {
    csOrders,
    allMachineDefinitions,
    defectCategories,
    qualityNonconformances,
    qualityCapas,
    saveDefectCategoryAction,
    createQualityNcrAction,
    transitionQualityNcrAction,
    saveQualityCapaAction,
  } = useErpData();

  const canManageNcr = hasQualityPermission(permissions, 'manage_ncr');
  const canManageCapa = hasQualityPermission(permissions, 'manage_capa');
  const canManageSettings = hasQualityPermission(permissions, 'manage_quality_settings');

  // Screen 10: Defect Category form
  const [defCode, setDefCode] = useState('');
  const [defName, setDefName] = useState('');
  const [defNameAr, setDefNameAr] = useState('');
  const [defCategory, setDefCategory] = useState('Printing');
  const [defSeverity, setDefSeverity] = useState<DefectSeverity>('Major');
  const [defStage, setDefStage] = useState<QualityStage | 'ALL'>('ALL');

  // Screen 11: NCR form & transition modal state
  const [ncrJobOrder, setNcrJobOrder] = useState('');
  const [ncrDefectCode, setNcrDefectCode] = useState('');
  const [ncrSeverity, setNcrSeverity] = useState<DefectSeverity>('Major');
  const [ncrQty, setNcrQty] = useState('0');
  const [ncrUnit, setNcrUnit] = useState('PCS');
  const [ncrDept, setNcrDept] = useState('Production');
  const [ncrMachine, setNcrMachine] = useState('');
  const [ncrDesc, setNcrDesc] = useState('');
  const [selectedNcrId, setSelectedNcrId] = useState<string | null>(null);
  const [ncrRootCauseDraft, setNcrRootCauseDraft] = useState('');
  const [ncrDispositionDraft, setNcrDispositionDraft] = useState<DispositionType>('Rework');

  // Screen 12: CAPA form state (5 Whys + Fishbone + Action Items)
  const [capaNcrId, setCapaNcrId] = useState('');
  const [capaJobOrder, setCapaJobOrder] = useState('');
  const [capaOwner, setCapaOwner] = useState(user?.name || '');
  const [capaDueDate, setCapaDueDate] = useState(() =>
    new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
  );
  const [capaProblem, setCapaProblem] = useState('');
  const [capaContainment, setCapaContainment] = useState('');
  const [capaRootCause, setCapaRootCause] = useState('');
  const [why1, setWhy1] = useState('');
  const [why2, setWhy2] = useState('');
  const [why3, setWhy3] = useState('');
  const [why4, setWhy4] = useState('');
  const [why5, setWhy5] = useState('');
  const [fishMan, setFishMan] = useState('');
  const [fishMachine, setFishMachine] = useState('');
  const [fishMaterial, setFishMaterial] = useState('');
  const [fishMethod, setFishMethod] = useState('');
  const [fishMeasurement, setFishMeasurement] = useState('');
  const [fishEnv, setFishEnv] = useState('');
  const [capaCorrective, setCapaCorrective] = useState('');
  const [capaPreventive, setCapaPreventive] = useState('');
  const [capaActionItems, setCapaActionItems] = useState<CapaActionItem[]>([
    {
      id: 'ACT-1',
      actionType: 'Corrective',
      description: '',
      assignedTo: user?.name || '',
      dueDate: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
      completed: false,
    },
  ]);

  const filteredNcrs = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    return qualityNonconformances.filter((n) => {
      if (filters.jobOrderNumber && (n.jobOrderNumber || '') !== filters.jobOrderNumber) return false;
      if (filters.machine && (n.machineName || '') !== filters.machine) return false;
      if (!matchesDateRange(n.createdAtDisplay, filters.dateFrom, filters.dateTo)) return false;
      if (q) {
        const hay = `${n.ncrNumber} ${n.jobOrderNumber || ''} ${n.defectName || ''} ${n.description} ${n.responsibleDepartment}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [qualityNonconformances, filters]);

  const filteredCapas = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    return qualityCapas.filter((c) => {
      if (filters.jobOrderNumber && (c.jobOrderNumber || '') !== filters.jobOrderNumber) return false;
      if (!matchesDateRange(c.createdAtDisplay, filters.dateFrom, filters.dateTo)) return false;
      if (q) {
        const hay = `${c.capaNumber} ${c.ncrNumber || ''} ${c.jobOrderNumber || ''} ${c.problemDescription} ${c.ownerName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [qualityCapas, filters]);

  const overdueCapas = useMemo(() => detectOverdueCapas(qualityCapas), [qualityCapas]);

  const defectPareto = useMemo(() => {
    const map = new Map<string, { label: string; count: number; affectedQty: number; severity: DefectSeverity }>();
    for (const n of filteredNcrs) {
      const label = n.defectName || n.defectCode || n.severity;
      const cur = map.get(label) || { label, count: 0, affectedQty: 0, severity: n.severity };
      cur.count += 1;
      cur.affectedQty += Number(n.affectedQty) || 0;
      map.set(label, cur);
    }
    const total = Array.from(map.values()).reduce((s, d) => s + d.count, 0) || 1;
    return Array.from(map.values())
      .map((d) => ({ ...d, pct: Math.round((d.count / total) * 100) }))
      .sort((a, b) => b.count - a.count);
  }, [filteredNcrs]);

  // ============================================================================
  // SCREEN 10: Defect Categories & Pareto Analysis
  // ============================================================================
  if (activeScreen === 'defects') {
    const handleSaveDefect = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!defCode.trim() || !defName.trim()) {
        onFeedback(isRTL ? 'يرجى إدخال كود واسم العيب.' : 'Defect code and name are required.', 'error');
        return;
      }
      const record: DefectCategoryRecord = {
        id: defCode.trim().toUpperCase(),
        defectCode: defCode.trim().toUpperCase(),
        name: defName.trim(),
        nameAr: defNameAr.trim() || undefined,
        category: defCategory,
        defaultSeverity: defSeverity,
        applicableStage: defStage,
        isActive: true,
        createdAtDisplay: nowDisplay(),
        createdAtMs: Date.now(),
      };
      try {
        await saveDefectCategoryAction(record);
        onFeedback(`${isRTL ? 'تم حفظ تصنيف العيب' : 'Saved Defect Category'}: ${record.defectCode}`, 'success');
        setDefCode('');
        setDefName('');
        setDefNameAr('');
      } catch (err) {
        onFeedback(err instanceof Error ? err.message : 'Failed to save defect category', 'error');
      }
    };

    return (
      <div className="space-y-6">
        <form onSubmit={handleSaveDefect} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <h3 className="text-sm font-bold text-slate-900">
            {isRTL ? 'إضافة تصنيف عيب قياسي' : 'Register Standard Defect Category'}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            <input type="text" value={defCode} onChange={(e) => setDefCode(e.target.value)} placeholder="Code (e.g. DEF-INK-01)" className="px-3 py-2 border border-slate-200 rounded-lg text-xs" />
            <input type="text" value={defName} onChange={(e) => setDefName(e.target.value)} placeholder="Defect Name (EN)" className="px-3 py-2 border border-slate-200 rounded-lg text-xs" />
            <input type="text" value={defNameAr} onChange={(e) => setDefNameAr(e.target.value)} placeholder="اسم العيب (عربي)" className="px-3 py-2 border border-slate-200 rounded-lg text-xs" />
            <select value={defCategory} onChange={(e) => setDefCategory(e.target.value)} className="px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white">
              <option value="Raw Paper">Raw Paper</option>
              <option value="Printing">Printing</option>
              <option value="Slitting">Slitting</option>
              <option value="Converting">Converting / Sealing</option>
              <option value="Handle">Handle / Glue</option>
              <option value="Packaging">Carton / Labeling</option>
            </select>
            <select value={defSeverity} onChange={(e) => setDefSeverity(e.target.value as DefectSeverity)} className="px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white">
              <option value="Minor">Minor</option>
              <option value="Major">Major</option>
              <option value="Critical">Critical</option>
            </select>
            <select value={defStage} onChange={(e) => setDefStage(e.target.value as QualityStage | 'ALL')} className="px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white">
              <option value="ALL">All Stages</option>
              {(['IQC', 'PRINTING', 'SLITTING', 'CONVERTING', 'FQC'] as QualityStage[]).map((st) => (
                <option key={st} value={st}>{stageLabel(st, isRTL)}</option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            disabled={!canManageSettings}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            {isRTL ? 'حفظ تصنيف العيب' : 'Save Defect Category'}
          </button>
        </form>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 font-bold text-sm text-slate-900">
              {isRTL ? 'دليل تصنيفات العيوب' : 'Defect Taxonomy Catalog'} ({defectCategories.length})
            </div>
            {defectCategories.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                {isRTL ? 'لا توجد تصنيفات عيوب مسجلة بعد.' : 'No custom defect categories defined yet.'}
              </div>
            ) : (
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2 px-4 font-bold">Code</th>
                    <th className="py-2 px-3 font-bold">Name</th>
                    <th className="py-2 px-3 font-bold">Category</th>
                    <th className="py-2 px-4 font-bold">Severity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {defectCategories.map((d) => (
                    <tr key={d.id}>
                      <td className="py-2 px-4 font-mono font-bold text-slate-900">{d.defectCode}</td>
                      <td className="py-2 px-3 font-semibold">{isRTL && d.nameAr ? d.nameAr : d.name}</td>
                      <td className="py-2 px-3 text-slate-600">{d.category}</td>
                      <td className="py-2 px-4">
                        <span className={`inline-flex px-2 py-0.5 rounded border text-[11px] font-semibold ${statusBadgeClass(d.defaultSeverity)}`}>
                          {d.defaultSeverity}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 font-bold text-sm text-slate-900">
              {isRTL ? 'تحليل باريتو للعيوب (من تقارير NCR الفعلية)' : 'Live Defect Pareto (From NCR Records)'}
            </div>
            {defectPareto.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                {isRTL ? 'لا توجد حالات عدم مطابقة في النطاق المحدد.' : 'No NCR defect incidents in selected filter scope.'}
              </div>
            ) : (
              <div className="p-4 space-y-2.5">
                {defectPareto.map((d) => (
                  <div key={d.label} className="space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-800">{d.label}</span>
                      <span className="font-mono tabular-nums text-slate-600">
                        {d.count} cases ({d.pct}%) · {formatNumber(d.affectedQty, 1)} qty
                      </span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded overflow-hidden">
                      <div className="h-full bg-rose-600 rounded" style={{ width: `${d.pct}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // SCREEN 11: Nonconformance Reports (NCR)
  // ============================================================================
  if (activeScreen === 'ncr') {
    const handleCreateNcr = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!ncrDesc.trim()) {
        onFeedback(isRTL ? 'وصف حالة عدم المطابقة مطلوب.' : 'NCR description is required.', 'error');
        return;
      }
      const qtyNum = Number(ncrQty) || 0;
      if (qtyNum < 0) {
        onFeedback(isRTL ? 'الكمية المتأثرة لا يمكن أن تكون سالبة.' : 'Affected quantity cannot be negative.', 'error');
        return;
      }
      const defMatch = defectCategories.find((d) => d.defectCode === ncrDefectCode);
      const record: QualityNcrRecord = {
        id: makeDocNumber('NCR'),
        ncrNumber: makeDocNumber('NCR'),
        jobOrderNumber: ncrJobOrder || undefined,
        defectCode: defMatch?.defectCode || ncrDefectCode || undefined,
        defectName: defMatch?.name || undefined,
        severity: ncrSeverity,
        affectedQty: qtyNum,
        unit: ncrUnit || 'PCS',
        description: ncrDesc.trim(),
        responsibleDepartment: ncrDept,
        machineName: ncrMachine || undefined,
        status: 'Open',
        raisedBy: user?.name || user?.email || 'QC',
        createdAtDisplay: nowDisplay(),
        createdAtMs: Date.now(),
      };
      try {
        await createQualityNcrAction(record);
        onFeedback(`${isRTL ? 'تم فتح تقرير عدم المطابقة' : 'Created NCR'}: ${record.ncrNumber}`, 'success');
        setNcrDesc('');
        setNcrQty('0');
      } catch (err) {
        onFeedback(err instanceof Error ? err.message : 'Failed to create NCR', 'error');
      }
    };

    const activeNcr = filteredNcrs.find((n) => n.id === selectedNcrId) || null;

    return (
      <div className="space-y-6">
        <form onSubmit={handleCreateNcr} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-rose-600" />
            <span>{t('qms.action.createNcr', 'Create Nonconformance Report (NCR)')}</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <select value={ncrJobOrder} onChange={(e) => setNcrJobOrder(e.target.value)} className="px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white">
              <option value="">{isRTL ? '— ربط بأمر شغل —' : '— Link Job Order —'}</option>
              {csOrders.map((o) => {
                const jn = o.jobOrderNumber || o.id;
                return <option key={o.id} value={jn}>{jn} — {o.clientName || o.client}</option>;
              })}
            </select>
            <select value={ncrDefectCode} onChange={(e) => setNcrDefectCode(e.target.value)} className="px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white">
              <option value="">{isRTL ? '— تصنيف العيب —' : '— Defect Category —'}</option>
              {defectCategories.map((d) => (
                <option key={d.id} value={d.defectCode}>{d.defectCode} — {d.name}</option>
              ))}
            </select>
            <select value={ncrSeverity} onChange={(e) => setNcrSeverity(e.target.value as DefectSeverity)} className="px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white">
              <option value="Minor">Minor</option>
              <option value="Major">Major</option>
              <option value="Critical">Critical</option>
            </select>
            <select value={ncrMachine} onChange={(e) => setNcrMachine(e.target.value)} className="px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white">
              <option value="">{isRTL ? '— الماكينة (اختياري) —' : '— Machine (Optional) —'}</option>
              {allMachineDefinitions.map((m) => (
                <option key={m.id} value={m.name}>{m.name}</option>
              ))}
            </select>
            <input type="number" min={0} step="0.01" value={ncrQty} onChange={(e) => setNcrQty(e.target.value)} placeholder="Affected Qty" className="px-3 py-2 border border-slate-200 rounded-lg text-xs font-mono tabular-nums" />
            <input type="text" value={ncrUnit} onChange={(e) => setNcrUnit(e.target.value)} placeholder="Unit (PCS / KG / ROLL)" className="px-3 py-2 border border-slate-200 rounded-lg text-xs" />
            <select value={ncrDept} onChange={(e) => setNcrDept(e.target.value)} className="px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white">
              <option value="Production">Production</option>
              <option value="Printing">Printing</option>
              <option value="Converting">Converting</option>
              <option value="Prepress / Artwork">Prepress / Artwork</option>
              <option value="Warehouse">Warehouse</option>
              <option value="Supplier">Supplier / Procurement</option>
            </select>
            <input type="text" value={ncrDesc} onChange={(e) => setNcrDesc(e.target.value)} placeholder={isRTL ? 'وصف حالة عدم المطابقة...' : 'Describe the nonconformance...'} className="px-3 py-2 border border-slate-200 rounded-lg text-xs" />
          </div>
          <button
            type="submit"
            disabled={!canManageNcr}
            className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            {t('qms.action.createNcr', 'Create NCR')}
          </button>
        </form>

        {/* Active NCR Workflow Drawer / Editor */}
        {activeNcr && (
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
              <div>
                <div className="text-sm font-bold text-slate-900">
                  {activeNcr.ncrNumber} — {activeNcr.jobOrderNumber || 'General'}
                </div>
                <div className="text-xs text-slate-600">{activeNcr.description}</div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{isRTL ? 'طباعة NCR' : 'Print NCR'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedNcrId(null)}
                  className="px-3 py-1.5 bg-slate-100 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  {t('common.close', 'Close')}
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {isRTL ? 'السبب الجذري (مطلوب قبل الإغلاق)' : 'Root Cause (Required before Closing)'}
                </label>
                <input
                  type="text"
                  value={ncrRootCauseDraft}
                  onChange={(e) => setNcrRootCauseDraft(e.target.value)}
                  placeholder={isRTL ? 'تحليل السبب الجذري...' : 'Root cause analysis...'}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {isRTL ? 'قرار التصرف (Disposition)' : 'Disposition Decision'}
                </label>
                <select
                  value={ncrDispositionDraft}
                  onChange={(e) => setNcrDispositionDraft(e.target.value as DispositionType)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Rework">{translateStatus('Rework')}</option>
                  <option value="UseAsIs">{translateStatus('UseAsIs')}</option>
                  <option value="Scrap">{translateStatus('Scrap')}</option>
                  <option value="ReturnToSupplier">{translateStatus('ReturnToSupplier')}</option>
                  <option value="SortAndSeparate">{translateStatus('SortAndSeparate')}</option>
                </select>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {(['Under Investigation', 'Action Required', 'Pending Verification', 'Closed'] as NcrStatus[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  disabled={!canManageNcr || activeNcr.status === 'Closed'}
                  onClick={async () => {
                    try {
                      await transitionQualityNcrAction({
                        ncr: activeNcr,
                        nextStatus: st,
                        rootCause: ncrRootCauseDraft || activeNcr.rootCause,
                        dispositionType: ncrDispositionDraft,
                      });
                      onFeedback(`${activeNcr.ncrNumber} -> ${translateStatus(st)}`, 'success');
                    } catch (err) {
                      onFeedback(err instanceof Error ? err.message : 'NCR transition failed', 'error');
                    }
                  }}
                  className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-40"
                >
                  {isRTL ? 'نقل إلى:' : 'Move to:'} {translateStatus(st)}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* NCR List */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 font-bold text-sm text-slate-900">
            {isRTL ? 'سجل تقارير عدم المطابقة NCR' : 'Nonconformance Reports Ledger'} ({filteredNcrs.length})
          </div>
          {filteredNcrs.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">{t('common.noRecords', 'No matching records found.')}</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-4 font-bold">NCR #</th>
                    <th className="py-2.5 px-3 font-bold">{t('common.jobOrder', 'Job Order #')}</th>
                    <th className="py-2.5 px-3 font-bold">Severity</th>
                    <th className="py-2.5 px-3 font-bold text-right">Qty</th>
                    <th className="py-2.5 px-3 font-bold">Department</th>
                    <th className="py-2.5 px-3 font-bold">{t('common.status', 'Status')}</th>
                    <th className="py-2.5 px-4 font-bold">{t('common.actions', 'Actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredNcrs.map((n) => (
                    <tr key={n.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono font-bold text-slate-900">{n.ncrNumber}</td>
                      <td className="py-2.5 px-3 font-mono">{n.jobOrderNumber || '—'}</td>
                      <td className="py-2.5 px-3">
                        <span className={`inline-flex px-2 py-0.5 rounded border text-[11px] font-semibold ${statusBadgeClass(n.severity)}`}>
                          {n.severity}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatNumber(n.affectedQty, 1)} {n.unit}</td>
                      <td className="py-2.5 px-3 text-slate-700">{n.responsibleDepartment}</td>
                      <td className="py-2.5 px-3">
                        <span className={`inline-flex px-2 py-0.5 rounded border text-[11px] font-semibold ${statusBadgeClass(n.status)}`}>
                          {translateStatus(n.status)}
                        </span>
                      </td>
                      <td className="py-2.5 px-4">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedNcrId(n.id);
                            setNcrRootCauseDraft(n.rootCause || '');
                            setNcrDispositionDraft(n.dispositionType || 'Rework');
                          }}
                          className="px-2.5 py-1 border border-slate-300 hover:bg-slate-100 rounded text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                        >
                          {isRTL ? 'تحقيق / إغلاق' : 'Investigate'}
                        </button>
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
  // SCREEN 12: CAPA (5 Whys, 6M Fishbone, Action Items & Overdue Detection)
  // ============================================================================
  const handleCreateCapa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!capaProblem.trim()) {
      onFeedback(isRTL ? 'وصف المشكلة مطلوب لإنشاء CAPA.' : 'Problem description is required.', 'error');
      return;
    }
    const linkedNcr = qualityNonconformances.find((n) => n.id === capaNcrId);
    const record: QualityCapaRecord = {
      id: makeDocNumber('CAPA'),
      capaNumber: makeDocNumber('CAPA'),
      ncrId: linkedNcr?.id,
      ncrNumber: linkedNcr?.ncrNumber,
      jobOrderNumber: capaJobOrder || linkedNcr?.jobOrderNumber,
      problemDescription: capaProblem.trim(),
      containmentAction: capaContainment.trim() || undefined,
      rootCause: capaRootCause.trim() || undefined,
      fiveWhys: [why1, why2, why3, why4, why5].map((w) => w.trim()).filter(Boolean),
      fishboneFactors: {
        man: fishMan.trim() || undefined,
        machine: fishMachine.trim() || undefined,
        material: fishMaterial.trim() || undefined,
        method: fishMethod.trim() || undefined,
        measurement: fishMeasurement.trim() || undefined,
        environment: fishEnv.trim() || undefined,
      },
      correctiveAction: capaCorrective.trim() || undefined,
      preventiveAction: capaPreventive.trim() || undefined,
      actions: capaActionItems.filter((a) => a.description.trim()),
      ownerName: capaOwner.trim() || user?.name || 'QA',
      dueDate: capaDueDate,
      effectivenessVerified: false,
      status: 'Open',
      createdAtDisplay: nowDisplay(),
      createdAtMs: Date.now(),
    };
    try {
      await saveQualityCapaAction(record);
      onFeedback(`${isRTL ? 'تم إنشاء خطة CAPA' : 'Created CAPA'}: ${record.capaNumber}`, 'success');
      setCapaProblem('');
      setCapaRootCause('');
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Failed to create CAPA', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {overdueCapas.length > 0 && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span className="font-semibold">
            {isRTL ? `يوجد ${overdueCapas.length} خطط CAPA متجاوزة لتاريخ الاستحقاق!` : `${overdueCapas.length} Overdue CAPA(s) require immediate verification/closure.`}
          </span>
        </div>
      )}

      <form onSubmit={handleCreateCapa} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <ClipboardList className="w-4 h-4 text-sky-600" />
          <span>{t('qms.action.createCapa', 'Create CAPA Plan (5 Whys + 6M Fishbone)')}</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <select value={capaNcrId} onChange={(e) => setCapaNcrId(e.target.value)} className="px-3 py-2 border border-slate-200 rounded-lg bg-white">
            <option value="">{isRTL ? '— ربط بـ NCR (اختياري) —' : '— Link NCR (Optional) —'}</option>
            {qualityNonconformances.map((n) => (
              <option key={n.id} value={n.id}>{n.ncrNumber} ({n.severity})</option>
            ))}
          </select>
          <select value={capaJobOrder} onChange={(e) => setCapaJobOrder(e.target.value)} className="px-3 py-2 border border-slate-200 rounded-lg bg-white">
            <option value="">{isRTL ? '— أمر الشغل —' : '— Job Order —'}</option>
            {csOrders.map((o) => {
              const jn = o.jobOrderNumber || o.id;
              return <option key={o.id} value={jn}>{jn} — {o.clientName || o.client}</option>;
            })}
          </select>
          <input type="text" value={capaOwner} onChange={(e) => setCapaOwner(e.target.value)} placeholder="Owner Name" className="px-3 py-2 border border-slate-200 rounded-lg" />
          <input type="date" value={capaDueDate} onChange={(e) => setCapaDueDate(e.target.value)} className="px-3 py-2 border border-slate-200 rounded-lg font-mono" />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs">
          <input type="text" value={capaProblem} onChange={(e) => setCapaProblem(e.target.value)} placeholder={isRTL ? 'وصف المشكلة الجوهرية *' : 'Problem Statement *'} className="px-3 py-2 border border-slate-200 rounded-lg" />
          <input type="text" value={capaContainment} onChange={(e) => setCapaContainment(e.target.value)} placeholder={isRTL ? 'إجراء الاحتواء الفوري' : 'Immediate Containment Action'} className="px-3 py-2 border border-slate-200 rounded-lg" />
          <input type="text" value={capaRootCause} onChange={(e) => setCapaRootCause(e.target.value)} placeholder={isRTL ? 'السبب الجذري المحدد' : 'Confirmed Root Cause'} className="px-3 py-2 border border-slate-200 rounded-lg" />
        </div>

        {/* 5 Whys & 6M Fishbone */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
            <div className="font-bold text-slate-800">5 Whys Analysis</div>
            {[
              [why1, setWhy1, 'Why 1'],
              [why2, setWhy2, 'Why 2'],
              [why3, setWhy3, 'Why 3'],
              [why4, setWhy4, 'Why 4'],
              [why5, setWhy5, 'Why 5 (Root)'],
            ].map(([val, setter, label], idx) => (
              <input
                key={idx}
                type="text"
                value={val as string}
                onChange={(e) => (setter as React.Dispatch<React.SetStateAction<string>>)(e.target.value)}
                placeholder={label as string}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded"
              />
            ))}
          </div>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
            <div className="font-bold text-slate-800">6M Fishbone (Ishikawa)</div>
            <div className="grid grid-cols-2 gap-2">
              <input type="text" value={fishMan} onChange={(e) => setFishMan(e.target.value)} placeholder="Man (Operator)" className="px-2.5 py-1.5 bg-white border border-slate-200 rounded" />
              <input type="text" value={fishMachine} onChange={(e) => setFishMachine(e.target.value)} placeholder="Machine" className="px-2.5 py-1.5 bg-white border border-slate-200 rounded" />
              <input type="text" value={fishMaterial} onChange={(e) => setFishMaterial(e.target.value)} placeholder="Material" className="px-2.5 py-1.5 bg-white border border-slate-200 rounded" />
              <input type="text" value={fishMethod} onChange={(e) => setFishMethod(e.target.value)} placeholder="Method" className="px-2.5 py-1.5 bg-white border border-slate-200 rounded" />
              <input type="text" value={fishMeasurement} onChange={(e) => setFishMeasurement(e.target.value)} placeholder="Measurement" className="px-2.5 py-1.5 bg-white border border-slate-200 rounded" />
              <input type="text" value={fishEnv} onChange={(e) => setFishEnv(e.target.value)} placeholder="Environment" className="px-2.5 py-1.5 bg-white border border-slate-200 rounded" />
            </div>
            <input type="text" value={capaCorrective} onChange={(e) => setCapaCorrective(e.target.value)} placeholder="Corrective Action Summary" className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded" />
            <input type="text" value={capaPreventive} onChange={(e) => setCapaPreventive(e.target.value)} placeholder="Preventive Action Summary" className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded" />
          </div>
        </div>

        {/* Action Items */}
        <div className="space-y-2 text-xs">
          <div className="flex items-center justify-between font-bold text-slate-700">
            <span>{isRTL ? 'بنود خطة التنفيذ' : 'CAPA Action Items'}</span>
            <button
              type="button"
              onClick={() =>
                setCapaActionItems((prev) => [
                  ...prev,
                  {
                    id: `ACT-${prev.length + 1}`,
                    actionType: 'Preventive',
                    description: '',
                    assignedTo: capaOwner || '',
                    dueDate: capaDueDate,
                    completed: false,
                  },
                ])
              }
              className="text-emerald-700 flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isRTL ? 'إضافة إجراء' : 'Add Action'}</span>
            </button>
          </div>
          {capaActionItems.map((act, idx) => (
            <div key={act.id} className="grid grid-cols-12 gap-2">
              <select
                value={act.actionType}
                onChange={(e) =>
                  setCapaActionItems((p) =>
                    p.map((x, i) => (i === idx ? { ...x, actionType: e.target.value as CapaActionItem['actionType'] } : x))
                  )
                }
                className="col-span-3 px-2 py-1.5 border border-slate-200 rounded bg-white"
              >
                <option value="Containment">Containment</option>
                <option value="Corrective">Corrective</option>
                <option value="Preventive">Preventive</option>
                <option value="Verification">Verification</option>
              </select>
              <input
                type="text"
                value={act.description}
                onChange={(e) =>
                  setCapaActionItems((p) => p.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x)))
                }
                placeholder="Action description..."
                className="col-span-5 px-2.5 py-1.5 border border-slate-200 rounded"
              />
              <input
                type="text"
                value={act.assignedTo}
                onChange={(e) =>
                  setCapaActionItems((p) => p.map((x, i) => (i === idx ? { ...x, assignedTo: e.target.value } : x)))
                }
                placeholder="Owner"
                className="col-span-2 px-2 py-1.5 border border-slate-200 rounded"
              />
              <input
                type="date"
                value={act.dueDate}
                onChange={(e) =>
                  setCapaActionItems((p) => p.map((x, i) => (i === idx ? { ...x, dueDate: e.target.value } : x)))
                }
                className="col-span-2 px-2 py-1.5 border border-slate-200 rounded font-mono"
              />
            </div>
          ))}
        </div>

        <button
          type="submit"
          disabled={!canManageCapa}
          className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
        >
          {t('qms.action.createCapa', 'Create CAPA')}
        </button>
      </form>

      {/* CAPA Ledger */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 font-bold text-sm text-slate-900">
          {isRTL ? 'سجل الإجراءات التصحيحية والوقائية CAPA' : 'CAPA Register'} ({filteredCapas.length})
        </div>
        {filteredCapas.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">{t('common.noRecords', 'No matching records found.')}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2.5 px-4 font-bold">CAPA #</th>
                  <th className="py-2.5 px-3 font-bold">NCR / Job #</th>
                  <th className="py-2.5 px-3 font-bold">Owner</th>
                  <th className="py-2.5 px-3 font-bold">Due Date</th>
                  <th className="py-2.5 px-3 font-bold">Effectiveness</th>
                  <th className="py-2.5 px-3 font-bold">{t('common.status', 'Status')}</th>
                  <th className="py-2.5 px-4 font-bold">{t('common.actions', 'Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCapas.map((c) => {
                  const isOverdue = overdueCapas.some((o) => o.id === c.id);
                  const displayStatus: CapaStatus = isOverdue && c.status !== 'Closed' ? 'Overdue' : c.status;
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono font-bold text-slate-900">{c.capaNumber}</td>
                      <td className="py-2.5 px-3 font-mono">{c.ncrNumber || c.jobOrderNumber || '—'}</td>
                      <td className="py-2.5 px-3">{c.ownerName}</td>
                      <td className="py-2.5 px-3 font-mono">{c.dueDate}</td>
                      <td className="py-2.5 px-3">
                        {c.effectivenessVerified ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Verified</span>
                          </span>
                        ) : (
                          <span className="text-slate-400">Pending</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className={`inline-flex px-2 py-0.5 rounded border text-[11px] font-semibold ${statusBadgeClass(displayStatus)}`}>
                          {translateStatus(displayStatus)}
                        </span>
                      </td>
                      <td className="py-2.5 px-4">
                        {canManageCapa && c.status !== 'Closed' && (
                          <div className="flex items-center gap-1.5">
                            {!c.effectivenessVerified && (
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await saveQualityCapaAction(
                                      {
                                        ...c,
                                        effectivenessVerified: true,
                                        effectivenessNotes: `Verified by ${user?.name || 'QA'} on ${nowDisplay()}`,
                                        status: 'Pending Verification',
                                      },
                                      c
                                    );
                                    onFeedback(`${c.capaNumber} effectiveness verified.`, 'success');
                                  } catch (err) {
                                    onFeedback(err instanceof Error ? err.message : 'CAPA update failed', 'error');
                                  }
                                }}
                                className="px-2 py-1 border border-emerald-300 text-emerald-800 bg-emerald-50 rounded text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                              >
                                {isRTL ? 'تحقق الفعالية' : 'Verify Effectiveness'}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await saveQualityCapaAction(
                                    {
                                      ...c,
                                      status: 'Closed',
                                    },
                                    c
                                  );
                                  onFeedback(`${c.capaNumber} closed.`, 'success');
                                } catch (err) {
                                  onFeedback(err instanceof Error ? err.message : 'Close blocked — verify effectiveness first', 'error');
                                }
                              }}
                              className="px-2 py-1 bg-slate-900 text-white rounded text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                            >
                              {isRTL ? 'إغلاق CAPA' : 'Close'}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
