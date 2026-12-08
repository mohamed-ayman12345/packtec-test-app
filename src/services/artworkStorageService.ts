import { ref, uploadBytesResumable, getDownloadURL, uploadString } from 'firebase/storage';
import DOMPurify from 'dompurify';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { storage } from '../lib/firebase';
import { ArtworkFileAsset, ArtworkSlotType, ArtworkVersionRecord } from '../types';

// Configure pdf.js worker locally from bundled asset (no external CDN dependency)
if (typeof window !== 'undefined' && pdfjsLib.GlobalWorkerOptions) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerSrc;
}

export const ALLOWED_ARTWORK_MIME_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/svg+xml',
] as const;

export const MAX_ARTWORK_FILE_BYTES = 25 * 1024 * 1024; // 25MB

export interface ArtworkUploadOptions {
  file: File;
  slotType: ArtworkSlotType;
  jobOrderNumber: string;
  versionNumber: number;
  uploadedBy: string;
  onProgress?: (pct: number) => void;
}

export function isSupportedArtworkFile(file: File): { ok: boolean; error?: string } {
  const nameLower = (file.name || '').toLowerCase();
  const extOk = /\.(pdf|png|jpg|jpeg|svg)$/i.test(nameLower);
  const mimeOk = ALLOWED_ARTWORK_MIME_TYPES.includes(
    file.type as (typeof ALLOWED_ARTWORK_MIME_TYPES)[number]
  );

  if (!extOk && !mimeOk) {
    return {
      ok: false,
      error: 'Unsupported file type. Allowed formats: PDF, PNG, JPG, JPEG, SVG.',
    };
  }
  if (file.size <= 0) {
    return { ok: false, error: 'Selected file is empty.' };
  }
  if (file.size > MAX_ARTWORK_FILE_BYTES) {
    return { ok: false, error: 'File exceeds the 25 MB upload limit.' };
  }
  return { ok: true };
}

export function sanitizeSvgText(svgRaw: string): string {
  return DOMPurify.sanitize(svgRaw, {
    USE_PROFILES: { svg: true, svgFilters: true },
    FORBID_TAGS: ['script', 'foreignObject', 'iframe', 'object', 'embed'],
    FORBID_ATTR: ['onload', 'onerror', 'onclick', 'onmouseover', 'onfocus'],
  });
}

function resolveMimeType(file: File): string {
  if (file.type) return file.type;
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  return 'image/jpeg';
}

export async function renderPdfFirstPageToDataUrl(
  data: ArrayBuffer | string,
  maxWidthPx = 900
): Promise<{ dataUrl: string; width: number; height: number } | null> {
  try {
    const loadingTask = pdfjsLib.getDocument(
      typeof data === 'string' ? { url: data } : { data: new Uint8Array(data) }
    );
    const pdf = await loadingTask.promise;
    const page = await pdf.getPage(1);
    const unscaledViewport = page.getViewport({ scale: 1 });
    const scale = Math.min(2, maxWidthPx / Math.max(1, unscaledViewport.width));
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    const dataUrl = canvas.toDataURL('image/png', 0.92);
    return { dataUrl, width: canvas.width, height: canvas.height };
  } catch (err) {
    console.warn('[artworkStorageService] PDF preview render failed:', err);
    return null;
  }
}

export async function uploadArtworkFileToStorage(
  opts: ArtworkUploadOptions
): Promise<ArtworkFileAsset> {
  const check = isSupportedArtworkFile(opts.file);
  if (!check.ok) {
    throw new Error(check.error || 'Invalid artwork file');
  }

  const safeJob = (opts.jobOrderNumber || 'UNASSIGNED').replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeName = opts.file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const assetId = `ARTFILE-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const mimeType = resolveMimeType(opts.file);
  const storagePath = `artwork/${safeJob}/v${opts.versionNumber}_${opts.slotType}_${Date.now()}_${safeName}`;
  const storageRef = ref(storage, storagePath);

  let uploadBlob: Blob = opts.file;
  if (mimeType === 'image/svg+xml' || safeName.toLowerCase().endsWith('.svg')) {
    const rawSvg = await opts.file.text();
    const sanitizedSvg = sanitizeSvgText(rawSvg);
    uploadBlob = new Blob([sanitizedSvg], { type: 'image/svg+xml' });
  }

  let downloadUrl = '';
  try {
    downloadUrl = await new Promise<string>((resolve, reject) => {
      const task = uploadBytesResumable(storageRef, uploadBlob, {
        contentType: mimeType,
        customMetadata: {
          jobOrderNumber: opts.jobOrderNumber,
          slotType: opts.slotType,
          versionNumber: String(opts.versionNumber),
          uploadedBy: opts.uploadedBy,
        },
      });
      task.on(
        'state_changed',
        (snap) => {
          if (opts.onProgress && snap.totalBytes > 0) {
            opts.onProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
          }
        },
        (err) => reject(err),
        async () => {
          try {
            const url = await getDownloadURL(task.snapshot.ref);
            resolve(url);
          } catch (urlErr) {
            reject(urlErr);
          }
        }
      );
    });
  } catch (err: any) {
    const msg = String(err?.message || err || '');
    if (msg.toLowerCase().includes('cors') || msg.toLowerCase().includes('network') || err?.code === 'storage/unauthorized') {
      throw new Error(
        `Firebase Storage upload blocked (${err?.code || 'CORS/Permission'}). Ensure storage.rules & GCS CORS are deployed for the PACKTEC bucket. Details: ${msg}`
      );
    }
    throw err;
  }

  let previewUrl: string | undefined;
  let previewDataUrl: string | undefined;
  if (mimeType === 'application/pdf') {
    try {
      const buf = await opts.file.arrayBuffer();
      const rendered = await renderPdfFirstPageToDataUrl(buf, 720);
      if (rendered) {
        previewDataUrl = rendered.dataUrl;
        try {
          const thumbPath = `artwork/${safeJob}/v${opts.versionNumber}_${opts.slotType}_${Date.now()}_thumb.png`;
          const thumbRef = ref(storage, thumbPath);
          await uploadString(thumbRef, rendered.dataUrl, 'data_url', {
            contentType: 'image/png',
          });
          previewUrl = await getDownloadURL(thumbRef);
        } catch {
          previewUrl = rendered.dataUrl;
        }
      }
    } catch {
      // PDF uploaded cleanly even if thumbnail extraction failed
    }
  } else {
    previewUrl = downloadUrl;
  }

  return {
    id: assetId,
    slot: opts.slotType,
    slotType: opts.slotType,
    fileName: opts.file.name,
    storagePath,
    downloadUrl,
    previewImageUrl: previewUrl,
    previewUrl,
    previewDataUrl,
    mimeType,
    fileSizeBytes: uploadBlob.size,
    sizeBytes: uploadBlob.size,
    versionNumber: opts.versionNumber,
    uploadedBy: opts.uploadedBy,
    uploadedAt: new Date().toISOString(),
    sanitizedSvg: mimeType === 'image/svg+xml' || safeName.toLowerCase().endsWith('.svg'),
  };
}

export async function uploadBag3dSnapshotToStorage(
  jobOrderNumber: string,
  versionNumber: number,
  pngDataUrl: string
): Promise<string> {
  const safeJob = (jobOrderNumber || 'UNASSIGNED').replace(/[^a-zA-Z0-9_-]/g, '_');
  const path = `bag3d/${safeJob}/v${versionNumber}_${Date.now()}_snapshot.png`;
  const snapRef = ref(storage, path);
  await uploadString(snapRef, pngDataUrl, 'data_url', { contentType: 'image/png' });
  return getDownloadURL(snapRef);
}

export function buildArtworkVersionRecord(params: {
  csOrderId: string;
  jobOrderNumber: string;
  versionNumber: number;
  files: ArtworkFileAsset[];
  notes?: string;
  createdBy: string;
  createdByEmail?: string;
}): ArtworkVersionRecord {
  const id = `ART-${(params.jobOrderNumber || params.csOrderId).replace(/[^a-zA-Z0-9_-]/g, '_')}-V${params.versionNumber}-${Date.now()}`;
  const nowIso = new Date().toISOString();
  const primary = params.files[0];
  return {
    id,
    orgId: 'packtec',
    csOrderId: params.csOrderId,
    salesOrderId: params.csOrderId,
    jobOrderNumber: params.jobOrderNumber,
    versionNumber: params.versionNumber,
    slot: primary?.slot || primary?.slotType,
    files: params.files,
    fileName: primary?.fileName,
    mimeType: primary?.mimeType,
    fileSizeBytes: primary?.fileSizeBytes ?? primary?.sizeBytes,
    storagePath: primary?.storagePath,
    downloadUrl: primary?.downloadUrl,
    previewImageUrl: primary?.previewImageUrl || primary?.previewUrl,
    status: 'Active',
    notes: params.notes,
    comment: params.notes,
    uploadedBy: params.createdBy,
    uploadedAt: nowIso,
    createdBy: params.createdBy,
    createdByEmail: params.createdByEmail,
    createdAt: nowIso,
    createdAtMs: Date.now(),
  };
}
