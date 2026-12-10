import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Printer,
  Settings,
  Shield,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useErpData } from '../../contexts/ErpDataContext';
import { useLanguage } from '../../i18n/LanguageContext';
import {
  ALL_QUALITY_PERMISSIONS,
  QUALITY_PERMISSION_LABELS,
  QualitySettingsRecord,
} from '../../types';
import {
  computeQualityDashboardAnalytics,
  DEFAULT_QUALITY_SETTINGS,
  runReadOnlyReconciliationAudit,
  SystemReconciliationFinding,
} from '../../services/qualityEngine';
import { hasQualityPermission } from '../../utils/rbac';
import { QualityGlobalFilters, QualityScreenId, stageLabel, statusBadgeClass } from './qualityUiHelpers';

interface ReportsAndSettingsProps {
  activeScreen: Extract<QualityScreenId, 'reports' | 'settings'>;
  filters: QualityGlobalFilters;
  onFeedback: (msg: string, type?: 'success' | 'error') => void;
}

export const QualityReportsAndSettings: React.FC<ReportsAndSettingsProps> = ({
  activeScreen,
  filters,
  onFeedback,
}) => {
  const { permissions, user } = useAuth();
  const { t, isRTL, formatNumber, translateStatus } = useLanguage();
  const {
    csOrders,
    planningJobs,
    inventoryBalances,
    finishedGoodsDeliveries,
    qualityInspections,
    qualityNonconformances,
    qualityHolds,
    qualityReworkOrders,
    qualityCapas,
    qualityReleases,
    supplierQualityRatings,
    customerComplaints,
    qualitySettings,
    saveQualitySettingsAction,
  } = useErpData();

  const canManageSettings = hasQualityPermission(permissions, 'manage_quality_settings');
  const currentSettings = qualitySettings || DEFAULT_QUALITY_SETTINGS;

  // Screen 18 state
  const [reportTab, setReportTab] = useState<'inspections' | 'ncr' | 'releases' | 'suppliers' | 'audit'>('inspections');
  const [auditFindings, setAuditFindings] = useState<SystemReconciliationFinding[] | null>(null);

  // Screen 19 state
  const [inspectionLevel, setInspectionLevel] = useState<'I' | 'II' | 'III'>(
    currentSettings.defaultInspectionLevel
  );
  const [aqlCrit, setAqlCrit] = useState(String(currentSettings.defaultAqlCritical));
  const [aqlMaj, setAqlMaj] = useState(String(currentSettings.defaultAqlMajor));
  const [aqlMin, setAqlMin] = useState(String(currentSettings.defaultAqlMinor));
  const [gatePreProd, setGatePreProd] = useState(currentSettings.enforcePreProductionQcGate);
  const [gateIqcHold, setGateIqcHold] = useState(currentSettings.enforceIqcQuarantineBeforeIssue);
  const [gateShippingRel, setGateShippingRel] = useState(currentSettings.requireQualityReleaseBeforeShipping);
  const [autoNcrOnReject, setAutoNcrOnReject] = useState(currentSettings.autoCreateNcrOnInspectionReject);

  const analytics = useMemo(
    () =>
      computeQualityDashboardAnalytics({
        inspections: qualityInspections,
        ncrs: qualityNonconformances,
        holds: qualityHolds,
        reworkOrders: qualityReworkOrders,
        capas: qualityCapas,
        releases: qualityReleases,
        complaints: customerComplaints,
      }),
    [
      qualityInspections,
      qualityNonconformances,
      qualityHolds,
      qualityReworkOrders,
      qualityCapas,
      qualityReleases,
      customerComplaints,
    ]
  );

  // ============================================================================
  // SCREEN 18: Quality Reports & System Integrity Reconciliation Audit
  // ============================================================================
  if (activeScreen === 'reports') {
    const handleExportExcel = () => {
      const wb = XLSX.utils.book_new();
      const inspSheet = XLSX.utils.json_to_sheet(
        qualityInspections.map((i) => ({
          InspectionNumber: i.inspectionNumber,
          Stage: i.stage,
          Mode: i.inspectionMode,
          JobOrder: i.jobOrderNumber || '-',
          Machine: i.machineName || '-',
          Shift: i.shift || '-',
          LotQty: i.qtyLot,
          Sampled: i.qtySampled,
          Accepted: i.qtyAccepted,
          Rejected: i.qtyRejected,
          Outcome: i.outcome,
          Status: i.status,
          Inspector: i.inspectorName,
          Date: i.inspectedAtDisplay,
        }))
      );
      XLSX.utils.book_append_sheet(wb, inspSheet, 'Inspections');

      const ncrSheet = XLSX.utils.json_to_sheet(
        qualityNonconformances.map((n) => ({
          NCRNumber: n.ncrNumber,
          JobOrder: n.jobOrderNumber || '-',
          Severity: n.severity,
          AffectedQty: n.affectedQty,
          Department: n.responsibleDepartment,
          RootCause: n.rootCause || '-',
          Disposition: n.dispositionType || '-',
          Status: n.status,
          Created: n.createdAtDisplay,
        }))
      );
      XLSX.utils.book_append_sheet(wb, ncrSheet, 'NCRs');

      const relSheet = XLSX.utils.json_to_sheet(
        qualityReleases.map((r) => ({
          ReleaseNumber: r.releaseNumber,
          JobOrder: r.jobOrderNumber,
          Customer: r.customer || '-',
          ReleasedQty: r.releasedQty,
          Unit: r.unit,
          Status: r.status,
          ApprovedBy: r.approvedBy || '-',
          ApprovedAt: r.approvedAtDisplay || '-',
        }))
      );
      XLSX.utils.book_append_sheet(wb, relSheet, 'Releases');

      XLSX.writeFile(wb, `PACKTEC_QMS_Report_${new Date().toISOString().slice(0, 10)}.xlsx`);
      onFeedback(isRTL ? 'تم تصدير تقرير الجودة بنجاح.' : 'QMS Workbook exported to Excel.', 'success');
    };

    const handleRunIntegrityAudit = () => {
      const res = runReadOnlyReconciliationAudit({
        csOrders,
        planningJobs,
        inventoryBalances,
        finishedGoodsDeliveries,
        qualityHolds,
        qualityReleases,
        qualityCapas,
        requireQualityReleaseBeforeShipping: currentSettings.requireQualityReleaseBeforeShipping,
      });
      setAuditFindings(res);
      setReportTab('audit');
      onFeedback(
        res.length === 0
          ? isRTL
            ? 'فحص النزاهة مكتمل: لا توجد أي مخالفات.'
            : 'System Integrity Audit complete: 0 issues detected.'
          : `${res.length} integrity finding(s) detected.`,
        res.length === 0 ? 'success' : 'error'
      );
    };

    return (
      <div className="space-y-5">
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              <span>{isRTL ? 'مركز تقارير الجودة وفحص تطابق البيانات' : 'Quality Analytics Reports & System Reconciliation'}</span>
            </h3>
            <p className="text-xs text-slate-500">
              {isRTL
                ? 'تقارير مستخرجة من السجلات الفعلية مع تصدير Excel وطباعة وفحص النزاهة'
                : 'Real-data operational quality reports with Excel export, print, and read-only ERP reconciliation audit'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRunIntegrityAudit}
              className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              {t('qms.action.runAudit', 'Run System Integrity Audit')}
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{t('common.exportExcel', 'Export Excel')}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 border border-slate-300 hover:bg-slate-50 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
          </div>
        </div>

        {/* Report Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
          {(
            [
              ['inspections', isRTL ? 'تقرير الفحص اليومي والورديات' : 'Daily / Shift Inspections'],
              ['ncr', isRTL ? 'تقرير أعمار NCR & CAPA' : 'NCR & CAPA Aging'],
              ['releases', isRTL ? 'سجل الإفراج النهائي' : 'Final Releases Register'],
              ['suppliers', isRTL ? 'تقرير جودة الموردين' : 'Supplier Scorecard'],
              ['audit', isRTL ? 'فحص تطابق المنظومة' : 'System Integrity Audit'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setReportTab(id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                reportTab === id ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Tab Contents */}
        {reportTab === 'inspections' && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div><span className="text-slate-500">Total Inspections:</span> <strong className="tabular-nums">{analytics.totalInspections}</strong></div>
              <div><span className="text-slate-500">FPY:</span> <strong className="tabular-nums text-emerald-700">{formatNumber(analytics.firstPassYieldPct, 1)}%</strong></div>
              <div><span className="text-slate-500">Defect Rate:</span> <strong className="tabular-nums text-rose-700">{formatNumber(analytics.defectRatePct, 2)}%</strong></div>
              <div><span className="text-slate-500">Scrap Rate:</span> <strong className="tabular-nums">{formatNumber(analytics.scrapRatePct, 2)}%</strong></div>
            </div>
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2 px-4 font-bold">Inspection #</th>
                  <th className="py-2 px-3 font-bold">Stage</th>
                  <th className="py-2 px-3 font-bold">Job #</th>
                  <th className="py-2 px-3 font-bold">Shift / Machine</th>
                  <th className="py-2 px-3 font-bold text-right">Lot / Rej</th>
                  <th className="py-2 px-4 font-bold">Outcome</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {qualityInspections
                  .filter((i) => !filters.jobOrderNumber || i.jobOrderNumber === filters.jobOrderNumber)
                  .map((i) => (
                    <tr key={i.id}>
                      <td className="py-2 px-4 font-mono font-bold">{i.inspectionNumber}</td>
                      <td className="py-2 px-3">{stageLabel(i.stage, isRTL)}</td>
                      <td className="py-2 px-3 font-mono">{i.jobOrderNumber || '—'}</td>
                      <td className="py-2 px-3">{i.shift || '—'} / {i.machineName || '—'}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">{i.qtyLot} / {i.qtyRejected}</td>
                      <td className="py-2 px-4">
                        <span className={`inline-flex px-2 py-0.5 rounded border text-[11px] font-semibold ${statusBadgeClass(i.outcome)}`}>
                          {translateStatus(i.outcome)}
                        </span>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}

        {reportTab === 'ncr' && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2 px-4 font-bold">NCR #</th>
                  <th className="py-2 px-3 font-bold">Job #</th>
                  <th className="py-2 px-3 font-bold">Severity</th>
                  <th className="py-2 px-3 font-bold">Root Cause</th>
                  <th className="py-2 px-4 font-bold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {qualityNonconformances.map((n) => (
                  <tr key={n.id}>
                    <td className="py-2 px-4 font-mono font-bold">{n.ncrNumber}</td>
                    <td className="py-2 px-3 font-mono">{n.jobOrderNumber || '—'}</td>
                    <td className="py-2 px-3">{n.severity}</td>
                    <td className="py-2 px-3 text-slate-600">{n.rootCause || 'Pending analysis'}</td>
                    <td className="py-2 px-4">{translateStatus(n.status)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {reportTab === 'releases' && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2 px-4 font-bold">Release #</th>
                  <th className="py-2 px-3 font-bold">Job #</th>
                  <th className="py-2 px-3 font-bold">Customer</th>
                  <th className="py-2 px-3 font-bold text-right">Qty</th>
                  <th className="py-2 px-4 font-bold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {qualityReleases.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2 px-4 font-mono font-bold">{r.releaseNumber}</td>
                    <td className="py-2 px-3 font-mono">{r.jobOrderNumber}</td>
                    <td className="py-2 px-3">{r.customer || '—'}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">{r.releasedQty} {r.unit}</td>
                    <td className="py-2 px-4">{translateStatus(r.status)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {reportTab === 'suppliers' && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2 px-4 font-bold">Supplier</th>
                  <th className="py-2 px-3 font-bold text-right">Lots</th>
                  <th className="py-2 px-3 font-bold text-right">Score</th>
                  <th className="py-2 px-4 font-bold">Tier</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {supplierQualityRatings.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2 px-4 font-bold">{s.supplierName}</td>
                    <td className="py-2 px-3 text-right tabular-nums">{s.totalLotsInspected}</td>
                    <td className="py-2 px-3 text-right tabular-nums font-bold">{s.qualityScore}</td>
                    <td className="py-2 px-4">{translateStatus(s.ratingTier)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {reportTab === 'audit' && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 font-bold text-sm text-slate-900">
              {isRTL ? 'نتائج فحص النزاهة والتطابق' : 'Read-Only ERP & QMS Integrity Audit Results'}
            </div>
            {auditFindings === null ? (
              <div className="p-8 text-center text-xs text-slate-500">
                {isRTL ? 'اضغط "تشغيل فحص تطابق المنظومة" أعلاه لفحص أوامر الشغل والمخزون والشحن.' : 'Click "Run System Integrity Audit" above to verify Job Order uniqueness, balances, CAPAs, and Shipping Releases.'}
              </div>
            ) : auditFindings.length === 0 ? (
              <div className="p-8 text-center text-xs text-emerald-700 font-semibold flex items-center justify-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                <span>{isRTL ? 'كافة الفحوصات سليمة ١٠٠٪ بدون أخطاء.' : 'All system integrity checks passed with 0 findings.'}</span>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {auditFindings.map((f, idx) => (
                  <div key={idx} className="p-3.5 flex items-start gap-3 text-xs">
                    <ShieldAlert className={`w-4 h-4 shrink-0 mt-0.5 ${f.severity === 'critical' ? 'text-rose-600' : 'text-amber-600'}`} />
                    <div>
                      <div className="font-bold text-slate-900 font-mono">{f.code} · {f.entityType} ({f.entityId})</div>
                      <div className="text-slate-600 mt-0.5">{f.message}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // ============================================================================
  // SCREEN 19: Quality Settings, Gates & Active RBAC Matrix
  // ============================================================================
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const record: QualitySettingsRecord = {
      id: 'default',
      defaultInspectionLevel: inspectionLevel,
      defaultAqlCritical: Number(aqlCrit) || 0,
      defaultAqlMajor: Number(aqlMaj) || 1.5,
      defaultAqlMinor: Number(aqlMin) || 4.0,
      enforcePreProductionQcGate: gatePreProd,
      enforceIqcQuarantineBeforeIssue: gateIqcHold,
      requireQualityReleaseBeforeShipping: gateShippingRel,
      autoCreateNcrOnInspectionReject: autoNcrOnReject,
      updatedBy: user?.name || user?.email || 'Admin',
    };
    try {
      await saveQualitySettingsAction(record);
      onFeedback(isRTL ? 'تم حفظ إعدادات وقواعد الجودة.' : 'Quality Settings & Gates saved.', 'success');
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Failed to save settings', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSaveSettings} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <Settings className="w-4 h-4 text-emerald-600" />
          <span>{isRTL ? 'إعدادات بوابات الجودة ومعايير AQL الافتراضية' : 'QMS Gate Controls & Default ISO 2859-1 AQL Rules'}</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Inspection Level</label>
            <select value={inspectionLevel} onChange={(e) => setInspectionLevel(e.target.value as 'I' | 'II' | 'III')} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white">
              <option value="I">Level I (Reduced)</option>
              <option value="II">Level II (Normal Default)</option>
              <option value="III">Level III (Tightened)</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Default AQL Critical</label>
            <input type="number" step="0.1" value={aqlCrit} onChange={(e) => setAqlCrit(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono" />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Default AQL Major</label>
            <input type="number" step="0.1" value={aqlMaj} onChange={(e) => setAqlMaj(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono" />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Default AQL Minor</label>
            <input type="number" step="0.1" value={aqlMin} onChange={(e) => setAqlMin(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono" />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2">
          {[
            [gatePreProd, setGatePreProd, isRTL ? 'تفعيل بوابة فحص ما قبل الإنتاج' : 'Enforce Pre-Production Quality Readiness Gate'],
            [gateIqcHold, setGateIqcHold, isRTL ? 'منع صرف الرولات والخامات تحت الحجر في WMS' : 'Block WMS Issuing of Quarantined / Held Reels & Stock'],
            [gateShippingRel, setGateShippingRel, isRTL ? 'إلزامية إذن الإفراج النهائي (Quality Release) قبل الشحن' : 'Require Approved Quality Release Before Finished Goods Dispatch'],
            [autoNcrOnReject, setAutoNcrOnReject, isRTL ? 'فتح تقرير NCR وحجر مخزني تلقائياً عند رفض الفحص' : 'Auto-Create NCR & Hold on Inspection Rejection'],
          ].map(([checked, setter, label], idx) => (
            <label key={idx} className="flex items-center gap-2.5 p-3 border border-slate-200 rounded-lg cursor-pointer bg-slate-50/70">
              <input
                type="checkbox"
                checked={checked as boolean}
                onChange={(e) => (setter as React.Dispatch<React.SetStateAction<boolean>>)(e.target.checked)}
                className="accent-emerald-600"
              />
              <span className="font-semibold text-slate-800">{label as string}</span>
            </label>
          ))}
        </div>

        <button
          type="submit"
          disabled={!canManageSettings}
          className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
        >
          {t('common.save', 'Save Settings')}
        </button>
      </form>

      {/* Active User QMS RBAC Matrix */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <Shield className="w-4 h-4 text-sky-600" />
          <span>
            {isRTL ? 'صلاحيات الجودة الفعالة لحسابك الحالي:' : 'Active QMS Permissions Matrix:'} ({permissions.qualityRole})
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
          {ALL_QUALITY_PERMISSIONS.map((perm) => {
            const granted = hasQualityPermission(permissions, perm);
            return (
              <div
                key={perm}
                className={`px-3 py-2 rounded-lg border flex items-center justify-between ${
                  granted ? 'bg-emerald-50/60 border-emerald-200 text-emerald-900' : 'bg-slate-50 border-slate-200 text-slate-400'
                }`}
              >
                <span className="font-medium">{QUALITY_PERMISSION_LABELS[perm]}</span>
                <span className="font-mono text-[10px] font-bold">{granted ? 'ALLOW' : 'DENY'}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
