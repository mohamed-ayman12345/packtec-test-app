import * as THREE from 'three';
import { Bag3DPanelArtworkPlacement, Bag3DPanelKey, Bag3DPaperSubstrate } from '../../types';
import { renderPdfFirstPageToDataUrl, sanitizeSvgText } from '../../services/artworkStorageService';

const SUBSTRATE_PALETTE: Record<
  Bag3DPaperSubstrate,
  { base: string; grain1: string; grain2: string; roughness: number }
> = {
  KraftBrown: {
    base: '#b98956',
    grain1: '#a57644',
    grain2: '#ca9c6b',
    roughness: 0.88,
  },
  WhiteKraft: {
    base: '#f6f7f9',
    grain1: '#ebedf0',
    grain2: '#ffffff',
    roughness: 0.72,
  },
  WhiteCoated: {
    base: '#fbfcfd',
    grain1: '#f1f3f6',
    grain2: '#ffffff',
    roughness: 0.42,
  },
  WtkKraft: {
    base: '#eadcc6',
    grain1: '#dccbb0',
    grain2: '#f4e9d8',
    roughness: 0.82,
  },
};

export function getSubstrateRoughness(substrate: Bag3DPaperSubstrate): number {
  return SUBSTRATE_PALETTE[substrate]?.roughness ?? 0.82;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

async function resolvePlacementImage(
  placement: Bag3DPanelArtworkPlacement
): Promise<HTMLImageElement | null> {
  const source = placement.previewDataUrl || placement.imageUrl;
  if (!source) return null;

  try {
    const lowerName = (placement.fileName || '').toLowerCase();
    const isPdf =
      placement.mimeType === 'application/pdf' ||
      lowerName.endsWith('.pdf') ||
      source.toLowerCase().includes('.pdf');

    if (isPdf && !placement.previewDataUrl) {
      const rendered = await renderPdfFirstPageToDataUrl(source, 800);
      if (!rendered) return null;
      return await loadImageElement(rendered.dataUrl);
    }

    const isSvg =
      placement.mimeType === 'image/svg+xml' ||
      lowerName.endsWith('.svg');

    if (isSvg && source.startsWith('data:image/svg+xml')) {
      const commaIdx = source.indexOf(',');
      const raw = commaIdx >= 0 ? decodeURIComponent(source.slice(commaIdx + 1)) : source;
      const safeSvg = sanitizeSvgText(raw);
      const blob = new Blob([safeSvg], { type: 'image/svg+xml' });
      const blobUrl = URL.createObjectURL(blob);
      try {
        return await loadImageElement(blobUrl);
      } finally {
        URL.revokeObjectURL(blobUrl);
      }
    }

    return await loadImageElement(source);
  } catch (err) {
    console.warn('[bagTexturePipeline] Unable to decode artwork image for 3D panel:', err);
    return null;
  }
}

export async function createPanelCanvasTexture(params: {
  panel: Bag3DPanelKey;
  substrate: Bag3DPaperSubstrate;
  placement?: Bag3DPanelArtworkPlacement;
  aspectRatio?: number;
  maxAnisotropy?: number;
}): Promise<THREE.CanvasTexture> {
  const width = 512;
  const height = Math.max(256, Math.min(1024, Math.round(512 / Math.max(0.4, params.aspectRatio || 0.8))));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const palette = SUBSTRATE_PALETTE[params.substrate] || SUBSTRATE_PALETTE.KraftBrown;
  ctx.fillStyle = palette.base;
  ctx.fillRect(0, 0, width, height);

  // Subtle deterministic paper fiber grain (no external textures needed)
  let seed = 42 + params.panel.length * 17;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  for (let i = 0; i < 1600; i++) {
    const x = nextRand() * width;
    const y = nextRand() * height;
    const len = 3 + nextRand() * 11;
    ctx.strokeStyle = i % 2 === 0 ? palette.grain1 : palette.grain2;
    ctx.globalAlpha = 0.14;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len, y + (nextRand() - 0.5) * 3);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Draw artwork placement if present
  if (params.placement && (params.placement.previewDataUrl || params.placement.imageUrl)) {
    const img = await resolvePlacementImage(params.placement);
    if (img) {
      const scale = Math.max(0.1, Math.min(3, params.placement.scale || 0.72));
      const offsetX = ((params.placement.offsetX || 0) / 100) * width;
      const offsetY = ((params.placement.offsetY || 0) / 100) * height;
      const rotRad = ((params.placement.rotationDeg || 0) * Math.PI) / 180;

      const imgAspect = Math.max(0.05, img.width / Math.max(1, img.height));
      const boxMaxW = width * 0.82 * scale;
      const boxMaxH = height * 0.82 * scale;
      let drawW = boxMaxW;
      let drawH = drawW / imgAspect;
      if (drawH > boxMaxH) {
        drawH = boxMaxH;
        drawW = drawH * imgAspect;
      }

      ctx.save();
      ctx.translate(width / 2 + offsetX, height / 2 + offsetY);
      ctx.rotate(rotRad);
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, params.maxAnisotropy || 4);
  tex.needsUpdate = true;
  return tex;
}

export function createPaperBumpTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const imgData = ctx.createImageData(size, size);
  let seed = 1337;
  for (let i = 0; i < imgData.data.length; i += 4) {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    const v = 120 + Math.floor((seed / 4294967296) * 24);
    imgData.data[i] = v;
    imgData.data[i + 1] = v;
    imgData.data[i + 2] = v;
    imgData.data[i + 3] = 255;
  }
  ctx.putImageData(imgData, 0, 0);
  const bump = new THREE.CanvasTexture(canvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(3, 3);
  bump.needsUpdate = true;
  return bump;
}
