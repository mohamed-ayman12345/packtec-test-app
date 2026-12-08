import React, { useState } from 'react';
import { Upload, RotateCw, Trash2, Image as ImageIcon } from 'lucide-react';
import {
  ArtworkFileAsset,
  Bag3DPanelArtworkPlacement,
  Bag3DPanelKey,
} from '../../types';
import { BAG_3D_PANELS } from './bagTypesAndMatrix';
import { useLanguage } from '../../i18n/LanguageContext';
import {
  isSupportedArtworkFile,
  renderPdfFirstPageToDataUrl,
  sanitizeSvgText,
} from '../../services/artworkStorageService';

interface Bag2DPanelEditorProps {
  selectedPanel: Bag3DPanelKey;
  onSelectPanel: (panel: Bag3DPanelKey) => void;
  placements: Partial<Record<Bag3DPanelKey, Bag3DPanelArtworkPlacement>>;
  onChangePlacement: (panel: Bag3DPanelKey, next?: Bag3DPanelArtworkPlacement) => void;
  orderArtworkAssets?: ArtworkFileAsset[];
}

export const Bag2DPanelEditor: React.FC<Bag2DPanelEditorProps> = ({
  selectedPanel,
  onSelectPanel,
  placements,
  onChangePlacement,
  orderArtworkAssets = [],
}) => {
  const { lang, t } = useLanguage();
  const [uploadErr, setUploadErr] = useState<string | null>(null);
  const current = placements[selectedPanel];

  const handleLocalFile = async (file: File) => {
    setUploadErr(null);
    const check = isSupportedArtworkFile(file);
    if (!check.ok) {
      setUploadErr(check.error || 'Unsupported file');
      return;
    }

    const lower = file.name.toLowerCase();
    let previewDataUrl = '';
    if (file.type === 'application/pdf' || lower.endsWith('.pdf')) {
      const buf = await file.arrayBuffer();
      const rendered = await renderPdfFirstPageToDataUrl(buf, 800);
      if (!rendered) {
        setUploadErr('Could not rasterize PDF first page for 3D UV wrap.');
        return;
      }
      previewDataUrl = rendered.dataUrl;
    } else if (file.type === 'image/svg+xml' || lower.endsWith('.svg')) {
      const text = await file.text();
      const safeSvg = sanitizeSvgText(text);
      previewDataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(safeSvg)}`;
    } else {
      previewDataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
    }

    onChangePlacement(selectedPanel, {
      panel: selectedPanel,
      fileName: file.name,
      mimeType: file.type || (lower.endsWith('.pdf') ? 'application/pdf' : 'image/png'),
      previewDataUrl,
      scale: current?.scale ?? 0.72,
      offsetX: current?.offsetX ?? 0,
      offsetY: current?.offsetY ?? 0,
      rotationDeg: current?.rotationDeg ?? 0,
    });
  };

  return (
    <div className="space-y-3">
      <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
        {t('studio.panelArtworkEditor', '2D Panel UV Artwork Placement')}
      </div>

      {/* Panel Selector Grid */}
      <div className="grid grid-cols-2 gap-1.5">
        {BAG_3D_PANELS.map((p) => {
          const active = selectedPanel === p.key;
          const hasArt = Boolean(placements[p.key]?.previewDataUrl || placements[p.key]?.imageUrl);
          return (
            <button
              key={p.key}
              type="button"
              onClick={() => onSelectPanel(p.key)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border text-left flex items-center justify-between cursor-pointer transition-colors ${
                active
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <span className="truncate">{lang === 'ar' ? p.labelAr : p.label}</span>
              {hasArt && (
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    active ? 'bg-white' : 'bg-emerald-500'
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Upload or Pick from Sales Order Assets */}
      <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <label className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer shadow-2xs">
            <Upload className="w-3.5 h-3.5 text-emerald-600" />
            <span>{t('studio.uploadPanelArtwork', 'Upload PDF / PNG / JPG / SVG')}</span>
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.svg,application/pdf,image/png,image/jpeg,image/svg+xml"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleLocalFile(file);
                e.currentTarget.value = '';
              }}
            />
          </label>

          {current && (
            <button
              type="button"
              onClick={() => onChangePlacement(selectedPanel, undefined)}
              className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
              title="Remove panel artwork"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {orderArtworkAssets.length > 0 && (
          <div className="space-y-1">
            <div className="text-[10px] font-bold uppercase text-slate-500">
              {t('studio.applyOrderAsset', 'Or apply from CS Order Artwork:')}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {orderArtworkAssets.map((asset) => (
                <button
                  key={asset.id}
                  type="button"
                  onClick={() =>
                    onChangePlacement(selectedPanel, {
                      panel: selectedPanel,
                      imageUrl: asset.downloadUrl,
                      previewDataUrl: asset.previewDataUrl || asset.previewUrl,
                      fileName: asset.fileName,
                      mimeType: asset.mimeType,
                      scale: current?.scale ?? 0.72,
                      offsetX: current?.offsetX ?? 0,
                      offsetY: current?.offsetY ?? 0,
                      rotationDeg: current?.rotationDeg ?? 0,
                    })
                  }
                  className="px-2 py-1 bg-white hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 rounded-md text-[10px] font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer max-w-[160px]"
                >
                  <ImageIcon className="w-3 h-3 text-emerald-600 shrink-0" />
                  <span className="truncate">{asset.fileName}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {uploadErr && <div className="text-[11px] font-semibold text-rose-600">{uploadErr}</div>}

        {current ? (
          <div className="space-y-2 pt-1 border-t border-slate-200/80">
            <div className="text-[11px] font-mono text-slate-600 truncate">
              {current.fileName || 'Placed Artwork'}
            </div>

            <div>
              <div className="flex justify-between text-[11px] font-semibold text-slate-600">
                <span>Scale</span>
                <span className="font-mono">{Math.round((current.scale || 0.72) * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.15}
                max={2.0}
                step={0.05}
                value={current.scale ?? 0.72}
                onChange={(e) =>
                  onChangePlacement(selectedPanel, { ...current, scale: Number(e.target.value) })
                }
                className="w-full accent-emerald-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <div className="flex justify-between text-[11px] font-semibold text-slate-600">
                  <span>Offset X</span>
                  <span className="font-mono">{current.offsetX ?? 0}%</span>
                </div>
                <input
                  type="range"
                  min={-45}
                  max={45}
                  step={1}
                  value={current.offsetX ?? 0}
                  onChange={(e) =>
                    onChangePlacement(selectedPanel, { ...current, offsetX: Number(e.target.value) })
                  }
                  className="w-full accent-emerald-600"
                />
              </div>

              <div>
                <div className="flex justify-between text-[11px] font-semibold text-slate-600">
                  <span>Offset Y</span>
                  <span className="font-mono">{current.offsetY ?? 0}%</span>
                </div>
                <input
                  type="range"
                  min={-45}
                  max={45}
                  step={1}
                  value={current.offsetY ?? 0}
                  onChange={(e) =>
                    onChangePlacement(selectedPanel, { ...current, offsetY: Number(e.target.value) })
                  }
                  className="w-full accent-emerald-600"
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-[11px] font-semibold text-slate-600">
                <span className="inline-flex items-center gap-1">
                  <RotateCw className="w-3 h-3" /> Rotation
                </span>
                <span className="font-mono">{current.rotationDeg ?? 0}°</span>
              </div>
              <input
                type="range"
                min={-180}
                max={180}
                step={5}
                value={current.rotationDeg ?? 0}
                onChange={(e) =>
                  onChangePlacement(selectedPanel, {
                    ...current,
                    rotationDeg: Number(e.target.value),
                  })
                }
                className="w-full accent-emerald-600"
              />
            </div>
          </div>
        ) : (
          <div className="text-[11px] text-slate-400">
            Select a panel and upload or link an artwork file to project live onto the 3D bag surface.
          </div>
        )}
      </div>
    </div>
  );
};
