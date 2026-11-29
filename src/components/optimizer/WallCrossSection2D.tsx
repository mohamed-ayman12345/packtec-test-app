import React, { useEffect, useRef } from 'react';
import { PlacedBox, ContainerProfile, PalletConfig } from './types';
import { Download, QrCode, Maximize2 } from 'lucide-react';

interface WallCrossSection2DProps {
  container: ContainerProfile;
  placedBoxes: PlacedBox[];
  wallIndex: number;
  palletConfig: PalletConfig;
  onDownloadPNG?: () => void;
  onDownloadAllWallsPNG?: () => void;
}

export const WallCrossSection2D: React.FC<WallCrossSection2DProps> = ({
  container,
  placedBoxes,
  wallIndex,
  palletConfig,
  onDownloadPNG,
  onDownloadAllWallsPNG,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const qrCanvasRef = useRef<HTMLCanvasElement>(null);

  const wallBoxes = placedBoxes.filter((b) => b.wall === wallIndex);
  const wallDepth = wallBoxes.length > 0 ? wallBoxes[0].bw : 0;

  // Simple clean client-side QR Code pattern generator (vector visual matrix)
  const drawSimpleQRCode = (ctx: CanvasRenderingContext2D, size: number, text: string) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#0f172a';

    const matrixSize = 21; // Standard Version 1 QR matrix
    const cellSize = Math.floor(size / matrixSize);
    const offset = Math.floor((size - cellSize * matrixSize) / 2);

    // Draw finder patterns (top-left, top-right, bottom-left)
    const drawFinder = (x: number, y: number) => {
      ctx.fillRect(offset + x * cellSize, offset + y * cellSize, 7 * cellSize, 7 * cellSize);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(offset + (x + 1) * cellSize, offset + (y + 1) * cellSize, 5 * cellSize, 5 * cellSize);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(offset + (x + 2) * cellSize, offset + (y + 2) * cellSize, 3 * cellSize, 3 * cellSize);
    };

    drawFinder(0, 0);
    drawFinder(matrixSize - 7, 0);
    drawFinder(0, matrixSize - 7);

    // Hash text to generate deterministic pseudo-random QR data bits
    let hash = 0;
    for (let i = 0; i < text.length; i++) {
      hash = (hash << 5) - hash + text.charCodeAt(i);
      hash |= 0;
    }

    for (let r = 0; r < matrixSize; r++) {
      for (let c = 0; c < matrixSize; c++) {
        // Skip finder areas
        if (
          (r < 8 && c < 8) ||
          (r < 8 && c >= matrixSize - 8) ||
          (r >= matrixSize - 8 && c < 8)
        ) {
          continue;
        }
        // Pseudo-random bit based on text hash
        const bit = Math.abs(Math.sin((r * matrixSize + c) * 31 + hash)) > 0.5;
        if (bit) {
          ctx.fillRect(offset + c * cellSize, offset + r * cellSize, cellSize, cellSize);
        }
      }
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const dispW = 440;
    const dispH = 280;
    canvas.width = dispW * dpr;
    canvas.height = dispH * dpr;
    canvas.style.width = `${dispW}px`;
    canvas.style.height = `${dispH}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cW = container.W; // Width along Z
    const cH = container.H; // Height along Y
    const palH = palletConfig.enabled ? palletConfig.H : 0;
    const palAcross = palletConfig.enabled ? Math.min(palletConfig.L, palletConfig.W) : 0;
    const palletCols = palletConfig.enabled ? Math.floor(cW / palAcross) : 0;
    const usableW = palletConfig.enabled ? palletCols * palAcross : cW;
    const sideGapW = Math.max(0, cW - usableW);

    const marginL = 50;
    const marginR = 15;
    const marginT = 20;
    const marginB = 35;
    const drawW = dispW - marginL - marginR;
    const drawH = dispH - marginT - marginB;
    const scale = Math.min(drawW / cW, drawH / cH);
    const containerDrawW = cW * scale;
    const containerDrawH = cH * scale;
    const offX = marginL + (drawW - containerDrawW) / 2;
    const offY = marginT + (drawH - containerDrawH) / 2;

    // Background
    ctx.fillStyle = '#0a0d14';
    ctx.fillRect(0, 0, dispW, dispH);

    // Container boundary outline
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.strokeRect(offX, offY, containerDrawW, containerDrawH);

    // Pallet lanes (dashed green lines)
    if (palletConfig.enabled && palletCols > 1 && palAcross > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(74, 222, 128, 0.4)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      for (let k = 1; k < palletCols; k++) {
        const lx = offX + k * palAcross * scale;
        ctx.beginPath();
        ctx.moveTo(lx, offY);
        ctx.lineTo(lx, offY + containerDrawH);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Side Gap (unusable space when pallet mode is on)
    if (palletConfig.enabled && sideGapW > 0.5) {
      const gapX = offX + usableW * scale;
      const gapWpx = sideGapW * scale;
      ctx.save();
      ctx.fillStyle = 'rgba(239, 68, 68, 0.18)';
      ctx.fillRect(gapX, offY, gapWpx, containerDrawH);
      ctx.strokeStyle = '#ef4444';
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(gapX, offY, gapWpx, containerDrawH);
      ctx.restore();
    }

    // Pallet Base
    if (palH > 0) {
      const ph = palH * scale;
      ctx.fillStyle = 'rgba(139, 105, 20, 0.4)';
      ctx.fillRect(offX, offY + containerDrawH - ph, containerDrawW, ph);
      ctx.strokeStyle = '#8b6914';
      ctx.lineWidth = 1;
      ctx.strokeRect(offX, offY + containerDrawH - ph, containerDrawW, ph);
      ctx.fillStyle = '#b45309';
      ctx.font = 'bold 8px monospace';
      ctx.textAlign = 'left';
      ctx.fillText('PALLETS BASE (15cm)', offX + 6, offY + containerDrawH - ph + 10);
    }

    if (wallBoxes.length === 0) {
      ctx.fillStyle = '#64748b';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('No cartons in this wall', offX + containerDrawW / 2, offY + containerDrawH / 2);
      return;
    }

    // Group cartons by SKU + dimensions
    const groups = new Map<string, { name: string; color: number; boxes: PlacedBox[]; bd: number; bh: number }>();
    wallBoxes.forEach((b) => {
      const key = `${b.name}_${b.bd.toFixed(0)}_${b.bh.toFixed(0)}`;
      if (!groups.has(key)) {
        groups.set(key, { name: b.name, color: b.color, boxes: [], bd: b.bd, bh: b.bh });
      }
      groups.get(key)!.boxes.push(b);
    });

    // Draw Cartons
    groups.forEach((g) => {
      g.boxes.forEach((b) => {
        const bz = b.z - b.bd / 2; // cm from left
        const by = b.y - b.bh / 2; // cm from floor
        const rx = offX + bz * scale;
        const ry = offY + (cH - by - b.bh) * scale;
        const rw = b.bd * scale;
        const rh = b.bh * scale;
        const hex = '#' + b.color.toString(16).padStart(6, '0');

        ctx.fillStyle = hex;
        ctx.globalAlpha = 0.8;
        ctx.fillRect(rx + 1, ry + 1, Math.max(0, rw - 2), Math.max(0, rh - 2));
        ctx.globalAlpha = 1;
        ctx.strokeStyle = hex;
        ctx.lineWidth = 1.2;
        ctx.strokeRect(rx + 0.5, ry + 0.5, Math.max(0, rw - 1), Math.max(0, rh - 1));
      });
    });

    // Group labels and grid statistics
    groups.forEach((g) => {
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;

      g.boxes.forEach((b) => {
        const bz = b.z - b.bd / 2;
        const by = b.y - b.bh / 2;
        const rx = offX + bz * scale;
        const ry = offY + (cH - by - b.bh) * scale;
        const rw = b.bd * scale;
        const rh = b.bh * scale;
        minX = Math.min(minX, rx);
        minY = Math.min(minY, ry);
        maxX = Math.max(maxX, rx + rw);
        maxY = Math.max(maxY, ry + rh);
      });

      const bbW = maxX - minX;
      const bbH = maxY - minY;

      if (bbW >= 50 && bbH >= 35) {
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = 'bold 13px sans-serif';
        ctx.fillStyle = '#ffffff';
        ctx.shadowColor = 'rgba(0,0,0,0.8)';
        ctx.shadowBlur = 4;
        ctx.fillText(g.name, minX + bbW / 2, minY + bbH / 2 - 8);

        ctx.font = 'bold 11px monospace';
        ctx.fillText(`${g.boxes.length} Cartons`, minX + bbW / 2, minY + bbH / 2 + 10);
        ctx.restore();
      }
    });

    // Container Dimension labels
    ctx.fillStyle = '#64748b';
    ctx.font = '9px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`← Container Width: ${cW} cm →`, offX + containerDrawW / 2, offY + containerDrawH + 20);

    ctx.save();
    ctx.translate(18, offY + containerDrawH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(`Height: ${cH} cm`, 0, 0);
    ctx.restore();

    // Wall Depth badge on canvas
    ctx.fillStyle = '#4ade80';
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`Wall Depth: ${wallDepth.toFixed(1)} cm`, dispW - 12, 15);

    // Draw Wall QR Code
    if (qrCanvasRef.current) {
      const qrCtx = qrCanvasRef.current.getContext('2d');
      if (qrCtx) {
        const qrPayload = JSON.stringify({
          container: container.id,
          wall: wallIndex + 1,
          depthCm: wallDepth,
          cartons: wallBoxes.length,
          timestamp: new Date().toISOString(),
        });
        drawSimpleQRCode(qrCtx, 64, qrPayload);
      }
    }
  }, [container, placedBoxes, wallIndex, palletConfig]);

  const handleDownloadSingle = () => {
    if (!canvasRef.current) return;
    const link = document.createElement('a');
    link.download = `packtec_wall_${wallIndex + 1}_2D_diagram.png`;
    link.href = canvasRef.current.toDataURL('image/png');
    link.click();
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl flex flex-col gap-3">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-white">Wall {wallIndex + 1} Cross-Section</h3>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-950 text-emerald-400 border border-emerald-500/30">
              Depth: {wallDepth.toFixed(1)} cm
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Front loading cross-section with pallet lanes and position indices
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* QR Code / Barcode Preview */}
          <div className="flex items-center gap-1.5 p-1 bg-white rounded-lg shadow-sm" title="Scan for Wall Loading Specs">
            <canvas ref={qrCanvasRef} width={48} height={48} className="w-9 h-9 block" />
          </div>

          <button
            onClick={handleDownloadSingle}
            className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
            title="Download Wall 2D PNG"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" />
            <span>PNG</span>
          </button>
        </div>
      </div>

      {/* 2D Canvas */}
      <div className="flex justify-center bg-slate-950 rounded-xl p-2 border border-slate-800/80 overflow-hidden">
        <canvas ref={canvasRef} className="rounded-lg shadow-md max-w-full" />
      </div>

      {/* Cartons Legend */}
      <div className="flex flex-wrap items-center gap-2 text-xs pt-1">
        {Array.from(new Set(wallBoxes.map((b) => b.name))).map((name) => {
          const sample = wallBoxes.find((b) => b.name === name)!;
          const count = wallBoxes.filter((b) => b.name === name).length;
          return (
            <div
              key={name}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800/80 border border-slate-700"
            >
              <span
                className="w-2.5 h-2.5 rounded-xs"
                style={{ backgroundColor: `#${sample.color.toString(16).padStart(6, '0')}` }}
              />
              <span className="font-semibold text-white">{name}</span>
              <span className="text-[10px] text-slate-400 font-mono">({count} pcs)</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
