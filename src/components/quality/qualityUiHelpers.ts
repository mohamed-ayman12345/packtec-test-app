import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { storage } from '../../lib/firebase';
import { QualityAttachment, QualityStage } from '../../types';
import { isSupportedArtworkFile } from '../../services/artworkStorageService';

export type QualityScreenId =
  | 'overview'
  | 'incoming'
  | 'pre_production'
  | 'printing'
  | 'slitting'
  | 'converting'
  | 'final'
  | 'plans'
  | 'results'
  | 'defects'
  | 'ncr'
  | 'capa'
  | 'holds'
  | 'rework'
  | 'releases'
  | 'suppliers'
  | 'complaints'
  | 'reports'
  | 'settings';

export interface QualityGlobalFilters {
  search: string;
  jobOrderNumber: string;
  stage: QualityStage | 'ALL';
  machine: string;
  shift: string;
  dateFrom: string;
  dateTo: string;
}

export function statusBadgeClass(status?: string): string {
  switch (status) {
    case 'Approved':
    case 'Accepted':
    case 'Released':
    case 'Closed':
    case 'Preferred':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'Rejected':
    case 'Critical':
    case 'Overdue':
    case 'Scrapped':
    case 'Revoked':
    case 'Probation':
      return 'bg-rose-50 text-rose-800 border-rose-200';
    case 'On Hold':
    case 'Open':
    case 'Pending Review':
    case 'Pending Verification':
    case 'Action Required':
    case 'Conditional':
    case 'Major':
    case 'Partially Released':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'In Progress':
    case 'Under Investigation':
    case 'Pending Re-Inspection':
    case 'CAPA Initiated':
    case 'Scheduled':
    case 'Responded':
      return 'bg-sky-50 text-sky-800 border-sky-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

export function stageLabel(stage: QualityStage, isRTL: boolean): string {
  const map: Record<QualityStage, { en: string; ar: string }> = {
    IQC: { en: 'Incoming QC (IQC)', ar: 'فحص الوارد (IQC)' },
    PRE_PRODUCTION: { en: 'Pre-Production', ar: 'ما قبل الإنتاج' },
    PRINTING: { en: 'Printing QC', ar: 'جودة الطباعة' },
    SLITTING: { en: 'Slitting QC', ar: 'جودة التقطيع' },
    CONVERTING: { en: 'Converting QC', ar: 'جودة التشكيل' },
    IN_PROCESS: { en: 'In-Process QC', ar: 'فحص أثناء التشغيل' },
    FQC: { en: 'Final AQL (FQC)', ar: 'الفحص النهائي (FQC)' },
  };
  return isRTL ? map[stage].ar : map[stage].en;
}

export async function uploadQualityEvidenceFile(
  file: File,
  folderKey: string,
  uploadedBy: string
): Promise<QualityAttachment> {
  const check = isSupportedArtworkFile(file);
  if (!check.ok) {
    throw new Error(check.error || 'Unsupported file type');
  }
  const safeFolder = (folderKey || 'GENERAL').replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `quality/${safeFolder}/${Date.now()}_${safeName}`;
  const storageRef = ref(storage, storagePath);

  const downloadUrl = await new Promise<string>((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, file, {
      contentType: file.type || 'application/octet-stream',
      customMetadata: {
        uploadedBy,
        folderKey: safeFolder,
      },
    });
    task.on(
      'state_changed',
      () => {},
      (err) => reject(err),
      async () => {
        try {
          resolve(await getDownloadURL(task.snapshot.ref));
        } catch (e) {
          reject(e);
        }
      }
    );
  });

  return {
    id: `QATT-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    fileName: file.name,
    downloadUrl,
    storagePath,
    mimeType: file.type || undefined,
    uploadedBy,
    uploadedAt: new Date().toISOString(),
  };
}

export function matchesDateRange(createdAtDisplay?: string, dateFrom?: string, dateTo?: string): boolean {
  if (!dateFrom && !dateTo) return true;
  if (!createdAtDisplay) return true;
  const isoDay = createdAtDisplay.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDay)) return true;
  if (dateFrom && isoDay < dateFrom) return false;
  if (dateTo && isoDay > dateTo) return false;
  return true;
}
