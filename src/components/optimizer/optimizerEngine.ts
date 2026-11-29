import {
  ContainerProfile,
  OrderItemSKU,
  PlacedBox,
  PalletConfig,
  CenterOfGravity,
  SkuSummaryItem,
  PackedPlanResult,
} from './types';

export const SKU_COLORS = [
  0x4ade80, // Emerald Green
  0x60a5fa, // Sky Blue
  0xf472b6, // Pink
  0xfbbf24, // Amber
  0xa78bfa, // Purple
  0x34d399, // Teal
  0xf87171, // Rose
  0x38bdf8, // Cyan
  0xfb923c, // Orange
  0xa3e635, // Lime
  0x818cf8, // Indigo
  0x2dd4bf, // Turquoise
];

export const DEFAULT_CONTAINER_PRESETS: ContainerProfile[] = [
  {
    id: '20ft',
    name: "20' Standard",
    L: 590,
    W: 235,
    H: 239,
    cbm: 33,
    maxKg: 26000,
    freightCost: 2200,
    color: '#3b82f6',
  },
  {
    id: '40ft',
    name: "40' Standard",
    L: 1203,
    W: 235,
    H: 239,
    cbm: 67,
    maxKg: 28000,
    freightCost: 3400,
    color: '#10b981',
  },
  {
    id: '40hc',
    name: "40' High Cube",
    L: 1203,
    W: 235,
    H: 269,
    cbm: 76,
    maxKg: 28000,
    freightCost: 3800,
    color: '#8b5cf6',
  },
];

export const DEFAULT_SAMPLE_SKUS: OrderItemSKU[] = [
  {
    id: 'SKU-TWIST-32',
    name: 'Twist Bag 32×14×40',
    l: 58,
    w: 38,
    h: 32,
    weight: 7.2,
    qty: 120,
    allowedRots: [true, true, true, true, true, true],
    lock: 'none',
    lockQty: 0,
    maxStackWeight: 50,
    fragile: false,
    color: 0x4ade80,
  },
  {
    id: 'SKU-FLAT-28',
    name: 'Flat Bag 28×16×29',
    l: 45,
    w: 35,
    h: 28,
    weight: 5.5,
    qty: 160,
    allowedRots: [true, true, true, true, true, true],
    lock: 'none',
    lockQty: 0,
    maxStackWeight: 45,
    fragile: false,
    color: 0x60a5fa,
  },
  {
    id: 'SKU-THERM-80',
    name: 'Thermal Rolls Carton',
    l: 48,
    w: 42,
    h: 24,
    weight: 12.0, // Heavy cartons
    qty: 90,
    allowedRots: [true, true, false, false, false, false], // Upright only
    lock: 'none',
    lockQty: 0,
    maxStackWeight: 75,
    fragile: false,
    color: 0xfbbf24,
  },
  {
    id: 'SKU-SOS-KRAFT',
    name: 'SOS Kraft Sacks',
    l: 60,
    w: 40,
    h: 36,
    weight: 8.4,
    qty: 70,
    allowedRots: [true, true, true, true, true, true],
    lock: 'none',
    lockQty: 0,
    maxStackWeight: 60,
    fragile: false,
    color: 0xa78bfa,
  },
];

// Helper: AABB for bounding box
export function aabb(box: { x: number; y: number; z: number; bw: number; bh: number; bd: number }) {
  return {
    minX: box.x - box.bw / 2,
    maxX: box.x + box.bw / 2,
    minY: box.y - box.bh / 2,
    maxY: box.y + box.bh / 2,
    minZ: box.z - box.bd / 2,
    maxZ: box.z + box.bd / 2,
  };
}

export function aabbOverlap(
  a: ReturnType<typeof aabb>,
  b: ReturnType<typeof aabb>,
  tol = 0.001
): boolean {
  return (
    a.minX < b.maxX - tol &&
    a.maxX > b.minX + tol &&
    a.minY < b.maxY - tol &&
    a.maxY > b.minY + tol &&
    a.minZ < b.maxZ - tol &&
    a.maxZ > b.minZ + tol
  );
}

export function overlapAreaXZ(
  aBox: { x: number; z: number; bw: number; bd: number },
  bBox: { x: number; z: number; bw: number; bd: number }
): number {
  const minAx = aBox.x - aBox.bw / 2;
  const maxAx = aBox.x + aBox.bw / 2;
  const minAz = aBox.z - aBox.bd / 2;
  const maxAz = aBox.z + aBox.bd / 2;

  const minBx = bBox.x - bBox.bw / 2;
  const maxBx = bBox.x + bBox.bw / 2;
  const minBz = bBox.z - bBox.bd / 2;
  const maxBz = bBox.z + bBox.bd / 2;

  const ix = Math.max(0, Math.min(maxAx, maxBx) - Math.max(minAx, minBx));
  const iz = Math.max(0, Math.min(maxAz, maxBz) - Math.max(minAz, minBz));
  return ix * iz;
}

export function getOrientations(
  l: number,
  w: number,
  h: number,
  allowedMask?: boolean[]
): Array<{ l: number; w: number; h: number; rotIdx: number; label: string }> {
  const perms = [
    { l, w, h, label: 'L×W×H' },
    { l, w: h, h: w, label: 'L×H×W' },
    { l: w, w: l, h, label: 'W×L×H' },
    { l: w, w: h, h: l, label: 'W×H×L' },
    { l: h, w: l, h: w, label: 'H×L×W' },
    { l: h, w, h: l, label: 'H×W×L' },
  ];

  const seen = new Set<string>();
  const out: Array<{ l: number; w: number; h: number; rotIdx: number; label: string }> = [];

  for (let i = 0; i < perms.length; i++) {
    if (Array.isArray(allowedMask) && allowedMask.length === 6 && !allowedMask[i]) continue;
    const p = perms[i];
    const key = `${p.l.toFixed(1)}-${p.w.toFixed(1)}-${p.h.toFixed(1)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ ...p, rotIdx: i });
  }

  return out;
}

export function evalSingleArrangement(
  orient: { l: number; w: number; h: number },
  cWidth: number,
  cHeight: number,
  palletH: number
) {
  const availH = cHeight - palletH;
  const cols = Math.floor((cWidth + 0.001) / orient.w);
  const rows = Math.floor((availH + 0.001) / orient.h);
  if (cols <= 0 || rows <= 0) return null;
  const total = cols * rows;
  const usedArea = cols * orient.w * (rows * orient.h);
  const totalArea = cWidth * availH;
  return { cols, rows, total, fillPct: usedArea / totalArea, orient };
}

// Stacking pressure calculator: for every box, find which boxes sit on top of it
export function calculateStackingPressures(
  placedBoxes: PlacedBox[],
  skusMap: Map<string, OrderItemSKU>
): PlacedBox[] {
  const tol = 0.5;
  const sortedByHeight = [...placedBoxes].sort((a, b) => a.y - b.y);

  // Map box id -> weight resting on top
  const loadOnTop = new Map<string, number>();
  placedBoxes.forEach((b) => loadOnTop.set(b.id, 0));

  for (let i = 0; i < sortedByHeight.length; i++) {
    const bottomBox = sortedByHeight[i];
    const bottomTop = bottomBox.y + bottomBox.bh / 2;
    const bottomArea = bottomBox.bw * bottomBox.bd;

    for (let j = i + 1; j < sortedByHeight.length; j++) {
      const topBox = sortedByHeight[j];
      const topBottom = topBox.y - topBox.bh / 2;

      // Check if top box is resting directly or indirectly on this level
      if (Math.abs(topBottom - bottomTop) <= tol) {
        const area = overlapAreaXZ(bottomBox, topBox);
        if (area > 0.01) {
          const topBoxArea = topBox.bw * topBox.bd;
          const fraction = Math.min(1, area / topBoxArea);
          const transferredWeight = (topBox.weight + (loadOnTop.get(topBox.id) || 0)) * fraction;
          loadOnTop.set(bottomBox.id, (loadOnTop.get(bottomBox.id) || 0) + transferredWeight);
        }
      }
    }
  }

  return placedBoxes.map((b) => {
    const sku = skusMap.get(b.skuId);
    const weightOnTop = Math.round((loadOnTop.get(b.id) || 0) * 10) / 10;
    const maxAllowed = sku?.maxStackWeight ?? b.weight * 5;
    const isOverloaded = weightOnTop > maxAllowed || (sku?.fragile && weightOnTop > 0);

    return {
      ...b,
      stackingWeightOnTop: weightOnTop,
      isOverloaded: !!isOverloaded,
    };
  });
}

// Center of Gravity (CoG) & Axle physics calculation
export function calculateCenterOfGravity(
  container: ContainerProfile,
  placedBoxes: PlacedBox[],
  palletConfig: PalletConfig
): CenterOfGravity {
  const L = container.L;
  const W = container.W;
  const H = container.H;

  if (placedBoxes.length === 0) {
    return {
      x: L / 2,
      y: H / 2,
      z: W / 2,
      xPct: 50,
      yPct: 50,
      zPct: 50,
      leftWeightKg: 0,
      rightWeightKg: 0,
      frontWeightKg: 0,
      backWeightKg: 0,
      lrDiffPct: 0,
      fbDiffPct: 0,
      lrStatus: 'balanced',
      fbStatus: 'balanced',
      kingpinKg: 0,
      tandemAxleKg: 0,
    };
  }

  let totalWeight = 0;
  let sumWX = 0;
  let sumWY = 0;
  let sumWZ = 0;

  let leftWeightKg = 0;
  let rightWeightKg = 0;
  let frontWeightKg = 0;
  let backWeightKg = 0;

  const halfW = W / 2;
  const halfL = L / 2;

  placedBoxes.forEach((b) => {
    const w = b.weight;
    totalWeight += w;
    sumWX += b.x * w;
    sumWY += b.y * w;
    sumWZ += b.z * w;

    // Lateral balance (Z axis = Width, 0 is Left, W is Right)
    if (b.z < halfW) {
      leftWeightKg += w;
    } else {
      rightWeightKg += w;
    }

    // Longitudinal balance (X axis = Length, 0 is Front/Kingpin, L is Rear/Door)
    if (b.x < halfL) {
      frontWeightKg += w;
    } else {
      backWeightKg += w;
    }
  });

  // Account for pallets if enabled
  if (palletConfig.enabled) {
    const palWeight = palletConfig.weightKg || 22;
    const palAlong = Math.max(palletConfig.L, palletConfig.W);
    const palAcross = Math.min(palletConfig.L, palletConfig.W);
    const lanes = Math.floor(W / palAcross);
    let px = 0;
    while (px + palAlong <= L) {
      for (let li = 0; li < lanes; li++) {
        const pz = li * palAcross + palAcross / 2;
        const pxCenter = px + palAlong / 2;
        totalWeight += palWeight;
        sumWX += pxCenter * palWeight;
        sumWY += (palletConfig.H / 2) * palWeight;
        sumWZ += pz * palWeight;
        if (pz < halfW) leftWeightKg += palWeight;
        else rightWeightKg += palWeight;
        if (pxCenter < halfL) frontWeightKg += palWeight;
        else backWeightKg += palWeight;
      }
      px += palAlong;
    }
  }

  const cogX = sumWX / totalWeight;
  const cogY = sumWY / totalWeight;
  const cogZ = sumWZ / totalWeight;

  const xPct = Math.round((cogX / L) * 1000) / 10;
  const yPct = Math.round((cogY / H) * 1000) / 10;
  const zPct = Math.round((cogZ / W) * 1000) / 10;

  // Percentage deviations from ideal 50%
  const lrDiffPct = Math.abs(zPct - 50);
  const fbDiffPct = Math.abs(xPct - 50);

  const lrStatus: CenterOfGravity['lrStatus'] =
    lrDiffPct <= 5 ? 'balanced' : lrDiffPct <= 12 ? 'slight_tilt' : 'imbalanced';

  const fbStatus: CenterOfGravity['fbStatus'] =
    fbDiffPct <= 6 ? 'balanced' : fbDiffPct <= 14 ? 'slight_tilt' : 'imbalanced';

  // Axle load estimation (Kingpin at X=100cm, Tandem axle group at X=L-150cm)
  const kingpinPos = 100;
  const tandemPos = Math.max(kingpinPos + 100, L - 150);
  const span = tandemPos - kingpinPos;
  const tandemFraction = Math.max(0, Math.min(1, (cogX - kingpinPos) / span));
  const tandemAxleKg = Math.round(totalWeight * tandemFraction);
  const kingpinKg = Math.round(totalWeight - tandemAxleKg);

  return {
    x: Math.round(cogX * 10) / 10,
    y: Math.round(cogY * 10) / 10,
    z: Math.round(cogZ * 10) / 10,
    xPct,
    yPct,
    zPct,
    leftWeightKg: Math.round(leftWeightKg),
    rightWeightKg: Math.round(rightWeightKg),
    frontWeightKg: Math.round(frontWeightKg),
    backWeightKg: Math.round(backWeightKg),
    lrDiffPct: Math.round(lrDiffPct * 10) / 10,
    fbDiffPct: Math.round(fbDiffPct * 10) / 10,
    lrStatus,
    fbStatus,
    kingpinKg,
    tandemAxleKg,
  };
}

// Financial metrics and smart container recommender
export function calculateFinancialsAndRecommendation(
  container: ContainerProfile,
  allContainers: ContainerProfile[],
  totalVolCbm: number,
  totalWeightKg: number,
  skuSummary: SkuSummaryItem[]
) {
  const freightCost = container.freightCost || 3400;
  const containerCbm = container.cbm;
  const usedCbm = Math.round(totalVolCbm * 100) / 100;
  const emptyCbm = Math.max(0, Math.round((containerCbm - usedCbm) * 100) / 100);
  const emptyCostUSD = Math.round((emptyCbm / containerCbm) * freightCost);
  const costPerCbmUSD = usedCbm > 0 ? Math.round((freightCost / usedCbm) * 10) / 10 : 0;
  const costPerKgUSD = totalWeightKg > 0 ? Math.round((freightCost / totalWeightKg) * 100) / 100 : 0;

  // Calculate per-SKU allocated freight cost
  const updatedSkuSummary = skuSummary.map((s) => {
    const fraction = usedCbm > 0 ? s.volCbm / usedCbm : 0;
    const allocated = Math.round(fraction * freightCost);
    const costPerUnit = s.loaded > 0 ? Math.round((allocated / s.loaded) * 100) / 100 : 0;
    return {
      ...s,
      allocatedFreightCost: allocated,
      costPerUnit,
    };
  });

  // Evaluate smart alternative container recommendations
  let recommendation: PackedPlanResult['recommendation'] = undefined;

  // If using a 40ft or 40HC container, but the total volume and weight easily fit in a 20ft (33 CBM, 26,000 kg)
  const container20 = allContainers.find((c) => c.id === '20ft');
  if (
    container20 &&
    container.id !== '20ft' &&
    usedCbm <= 28.5 &&
    totalWeightKg <= container20.maxKg * 0.95
  ) {
    const savings = Math.max(0, freightCost - container20.freightCost);
    recommendation = {
      suggestedContainerId: '20ft',
      suggestedContainerName: "20' Standard Container",
      costSavingsUSD: savings,
      reason: `Your cargo volume (${usedCbm} CBM) and weight (${totalWeightKg.toLocaleString()} kg) comfortably fit inside a 20ft container. Downsizing saves ~$${savings} on ocean freight.`,
    };
  } else if (container.id === '40ft' && usedCbm > 62 && containerCbm - usedCbm < 4) {
    // Recommend 40' HC if cramped
    const container40hc = allContainers.find((c) => c.id === '40hc');
    if (container40hc) {
      recommendation = {
        suggestedContainerId: '40hc',
        suggestedContainerName: "40' High Cube",
        costSavingsUSD: 0,
        reason: `Your 40ft container is near maximum capacity (${usedCbm} CBM). Upgrading to a 40' HC gives you +9 CBM extra headroom for more cartons with minimal cost increment.`,
      };
    }
  }

  return {
    financials: {
      freightCost,
      usedCbm,
      emptyCbm,
      emptyCostUSD,
      costPerCbmUSD,
      costPerKgUSD,
    },
    skuSummary: updatedSkuSummary,
    recommendation,
  };
}

// MAIN PACKING OPTIMIZER FUNCTION
export function executePackingOptimization(
  container: ContainerProfile,
  allContainers: ContainerProfile[],
  skus: OrderItemSKU[],
  palletConfig: PalletConfig,
  allowDepthMix: boolean,
  enforceFullLock = true
): PackedPlanResult {
  const cLen = container.L;
  const cWid = container.W;
  const cHei = container.H;
  const palH = palletConfig.enabled ? palletConfig.H : 0;

  // Pallet lane setup
  let palAcross = 0;
  let palletCols = 0;
  let usableWid = cWid;

  if (palletConfig.enabled) {
    palAcross = Math.min(palletConfig.L, palletConfig.W);
    palletCols = Math.floor((cWid + 0.0001) / palAcross);
    usableWid = palletCols * palAcross;
  }

  const depthCompatible = (cartonDepth: number, wallDepth: number) => {
    if (allowDepthMix) return cartonDepth <= wallDepth + 0.001;
    return Math.abs(cartonDepth - wallDepth) <= 0.5;
  };

  const placedBoxes: PlacedBox[] = [];
  let totalPlaced = 0;
  let totalVol = 0;
  let totalWeight = 0;
  let wallIdx = 0;

  const skusMap = new Map<string, OrderItemSKU>();
  skus.forEach((s) => skusMap.set(s.id, s));

  // Prepare inventory clone
  const inventory = skus.map((ct, i) => ({
    id: ct.id,
    idx: i,
    name: ct.name,
    lCm: ct.l,
    wCm: ct.w,
    hCm: ct.h,
    weight: ct.weight || 1,
    color: ct.color ?? SKU_COLORS[i % SKU_COLORS.length],
    remaining: ct.qty,
    startQty: ct.qty,
    lock: ct.lock,
    lockQty: ct.lockQty || 0,
    mustPlace: ct.lock === 'full' ? ct.qty : ct.lock === 'partial' ? ct.lockQty : 0,
    orientations: getOrientations(ct.l, ct.w, ct.h, ct.allowedRots),
    placedCount: 0,
    placedVol: 0,
    loaded: 0,
  }));

  // Sort: Locks first, then heavy-on-bottom, then larger volume
  inventory.sort((a, b) => {
    const rank = (x: typeof a) => (x.lock === 'full' ? 2 : x.lock === 'partial' ? 1 : 0);
    if (rank(a) !== rank(b)) return rank(b) - rank(a);
    if ((b.weight || 0) !== (a.weight || 0)) return (b.weight || 0) - (a.weight || 0);
    return b.lCm * b.wCm * b.hCm - a.lCm * a.wCm * a.hCm;
  });

  const pushBoxSafe = (box: PlacedBox) => {
    const ca = aabb(box);
    for (const b of placedBoxes) {
      if (aabbOverlap(ca, aabb(b))) return false;
    }
    placedBoxes.push(box);
    return true;
  };

  const pushBoxWithSupport = (box: PlacedBox, floorY: number, supportRatio = 0.8) => {
    const tol = 0.2;
    const baseArea = box.bw * box.bd;
    const wallBoxes = placedBoxes.filter((b) => b.wall === box.wall);
    const candidates = [floorY];

    for (const b of wallBoxes) {
      const area = overlapAreaXZ(box, b);
      if (area > 0.001) {
        const topB = b.y + b.bh / 2;
        if (topB <= box.y - box.bh / 2 + tol) {
          candidates.push(topB);
        }
      }
    }
    candidates.sort((a, b) => b - a);

    for (const bottom of candidates) {
      const test = { ...box, y: bottom + box.bh / 2 };
      let collide = false;
      for (const b of wallBoxes) {
        if (aabbOverlap(aabb(test), aabb(b))) {
          collide = true;
          break;
        }
      }
      if (collide) continue;

      if (bottom <= floorY + tol) {
        box.y = floorY + box.bh / 2;
        return pushBoxSafe(box);
      } else {
        let supportArea = 0;
        let invalidWeightSupport = false;
        for (const b of wallBoxes) {
          const topB = b.y + b.bh / 2;
          if (Math.abs(topB - bottom) <= tol) {
            const area = overlapAreaXZ(test, b);
            if (area > 0.001) {
              if ((b.weight || 0) + 1e-9 < (test.weight || 0)) {
                invalidWeightSupport = true;
                break;
              }
              supportArea += area;
            }
          }
        }
        if (!invalidWeightSupport && supportArea >= supportRatio * baseArea) {
          box.y = bottom + box.bh / 2;
          return pushBoxSafe(box);
        }
      }
    }
    return false;
  };

  let xPos = 0;

  while (xPos < cLen) {
    const anyLeft = inventory.some((inv) => inv.remaining > 0);
    if (!anyLeft) break;

    const fullLeft = enforceFullLock && inventory.some((inv) => inv.lock === 'full' && inv.remaining > 0);
    const maxDepthRemaining = allowDepthMix
      ? Math.max(
          ...inventory
            .filter((i) => i.remaining > 0)
            .flatMap((i) => i.orientations.map((o) => o.l))
        )
      : 0;

    let bestWall: {
      invIdx: number;
      orient: { l: number; w: number; h: number };
      cols: number;
      rows: number;
      canPlace: number;
      depth: number;
      fillPct: number;
    } | null = null;
    let bestScore = -1;

    for (const inv of inventory) {
      if (inv.remaining <= 0) continue;
      if (fullLeft && inv.lock !== 'full') continue;

      for (const orient of inv.orientations) {
        if (xPos + orient.l > cLen + 0.001) continue;
        const arr = evalSingleArrangement(orient, usableWid, cHei, palH);
        if (!arr) continue;
        const canPlace = Math.min(arr.total, inv.remaining);
        if (canPlace === 0) continue;

        const volUsed = canPlace * orient.l * orient.w * orient.h;
        const wallVol = orient.l * usableWid * (cHei - palH);
        let score = (volUsed / wallVol) * arr.fillPct;

        if (allowDepthMix && maxDepthRemaining > 0) {
          score *= 1 + 0.06 * (orient.l / maxDepthRemaining);
        }
        if (inv.mustPlace > 0 && inv.remaining > 0) score *= 1.5;

        const remAfter = inv.remaining - canPlace;
        if (remAfter === 0) score *= 1.35;
        if (inv.loaded > 0) score *= 1.07;

        if (score > bestScore) {
          bestScore = score;
          bestWall = {
            invIdx: inv.idx,
            orient,
            cols: arr.cols,
            rows: arr.rows,
            canPlace,
            depth: orient.l,
            fillPct: arr.fillPct,
          };
        }
      }
    }

    if (!bestWall) break;

    const bw = bestWall;
    const inv = inventory.find((i) => i.idx === bw.invIdx)!;
    let placed = 0;
    let actualMaxRow = 0;

    for (let row = 0; row < bw.rows && placed < bw.canPlace; row++) {
      for (let col = 0; col < bw.cols && placed < bw.canPlace; col++) {
        const yPos = palH + row * bw.orient.h;
        const zPos = col * bw.orient.w;

        const candidate: PlacedBox = {
          id: `box-${totalPlaced + 1}`,
          skuId: inv.id,
          name: inv.name,
          x: xPos + bw.orient.l / 2,
          y: yPos + bw.orient.h / 2,
          z: zPos + bw.orient.w / 2,
          bw: bw.orient.l,
          bh: bw.orient.h,
          bd: bw.orient.w,
          weight: inv.weight,
          wall: wallIdx,
          index: totalPlaced,
          color: inv.color,
          stackingWeightOnTop: 0,
          isOverloaded: false,
        };

        if (!pushBoxSafe(candidate)) continue;

        const boxVol = bw.orient.l * bw.orient.w * bw.orient.h;
        placed++;
        totalPlaced++;
        totalVol += boxVol;
        totalWeight += inv.weight;
        inv.placedCount++;
        inv.placedVol += boxVol;
        inv.loaded++;
        actualMaxRow = Math.max(actualMaxRow, row + 1);
      }
    }

    inv.remaining -= placed;
    if (inv.mustPlace > 0) inv.mustPlace = Math.max(0, inv.mustPlace - placed);

    // Gap filling at top
    const actualUsedHeight = actualMaxRow * bw.orient.h;
    const gapTop = cHei - palH - actualUsedHeight;

    if (gapTop > 5) {
      let bestTop: {
        gInv: typeof inv;
        gOr: { l: number; w: number; h: number };
        gCols: number;
        gRows: number;
        gTotal: number;
        score: number;
      } | null = null;

      for (const gInv of inventory) {
        if (gInv.remaining <= 0) continue;
        if (fullLeft && gInv.lock !== 'full') continue;

        for (const gOr of gInv.orientations) {
          if (gOr.h > gapTop + 0.001 || !depthCompatible(gOr.l, bw.depth)) continue;
          const gCols = Math.floor((usableWid + 0.001) / gOr.w);
          const gRows = Math.floor((gapTop + 0.001) / gOr.h);
          const gTotal = Math.min(gCols * gRows, gInv.remaining);
          if (gTotal <= 0) continue;
          const fillPct = (gCols * gOr.w) / usableWid;
          const score = gTotal * fillPct;
          if (!bestTop || score > bestTop.score) {
            bestTop = { gInv, gOr, gCols, gRows, gTotal, score };
          }
        }
      }

      if (bestTop) {
        const { gInv, gOr, gCols, gRows, gTotal } = bestTop;
        const wallSoFar = placedBoxes.filter((b) => b.wall === wallIdx);
        const currentTop = wallSoFar.length ? Math.max(...wallSoFar.map((b) => b.y + b.bh / 2)) : palH;
        let gPlaced = 0;

        for (let gr = 0; gr < gRows && gPlaced < gTotal; gr++) {
          for (let gc = 0; gc < gCols && gPlaced < gTotal; gc++) {
            if (gInv.remaining <= 0) break;
            const boxVol = gOr.l * gOr.w * gOr.h;
            const candidate: PlacedBox = {
              id: `box-${totalPlaced + 1}`,
              skuId: gInv.id,
              name: gInv.name,
              x: xPos + gOr.l / 2,
              y: currentTop + gr * gOr.h + gOr.h / 2,
              z: gc * gOr.w + gOr.w / 2,
              bw: gOr.l,
              bh: gOr.h,
              bd: gOr.w,
              weight: gInv.weight,
              wall: wallIdx,
              index: totalPlaced,
              color: gInv.color,
              stackingWeightOnTop: 0,
              isOverloaded: false,
            };

            if (pushBoxWithSupport(candidate, palH, 0.8)) {
              gInv.remaining--;
              gInv.placedCount++;
              gInv.placedVol += boxVol;
              gPlaced++;
              totalPlaced++;
              totalVol += boxVol;
              totalWeight += gInv.weight;
            }
          }
        }
      }
    }

    xPos += bw.depth;
    wallIdx++;
  }

  // Calculate Stacking Pressures & Overload validation
  const analyzedBoxes = calculateStackingPressures(placedBoxes, skusMap);

  // Calculate Center of Gravity
  const cog = calculateCenterOfGravity(container, analyzedBoxes, palletConfig);

  const containerVol = (cLen * cWid * cHei) / 1000000; // in CBM
  const totalVolCbm = Math.round((totalVol / 1000000) * 1000) / 1000;
  const util = Math.round((totalVolCbm / containerVol) * 1000) / 10;

  // SKU Summary
  const skuSummary: SkuSummaryItem[] = inventory.map((inv) => ({
    skuId: inv.id,
    name: inv.name,
    color: inv.color,
    loaded: inv.placedCount,
    total: inv.startQty,
    volCbm: Math.round((inv.placedVol / 1000000) * 1000) / 1000,
    pct: Math.round((inv.placedVol / (cLen * cWid * cHei)) * 1000) / 10,
    weightKg: Math.round(inv.placedCount * inv.weight * 10) / 10,
    allocatedFreightCost: 0,
    costPerUnit: 0,
  }));

  // Financials & Smart Container Recommendation
  const { financials, skuSummary: updatedSkuSummary, recommendation } =
    calculateFinancialsAndRecommendation(
      container,
      allContainers,
      totalVolCbm,
      totalWeight,
      skuSummary
    );

  return {
    container,
    totalPlaced,
    totalVolCbm,
    containerVolCbm: Math.round(containerVol * 10) / 10,
    utilizationPct: util,
    totalWeightKg: Math.round(totalWeight),
    maxWeightKg: container.maxKg,
    totalWalls: wallIdx,
    placedBoxes: analyzedBoxes,
    skuSummary: updatedSkuSummary,
    cog,
    financials,
    recommendation,
    palletConfig,
    allowDepthMix,
    timestamp: new Date().toISOString(),
  };
}
