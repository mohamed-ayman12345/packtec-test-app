import { Bag3DBagType, Bag3DHandleType, Bag3DPanelKey } from '../../types';

export const BAG_3D_TYPES: readonly Bag3DBagType[] = [
  'Bag',
  'Flour',
  'Sos',
  'V bottom',
  'Envelope',
  'Thermal',
  'Sheet',
  'P.bag',
] as const;

export const BAG_3D_HANDLE_TYPES: readonly Bag3DHandleType[] = [
  'Flat',
  'Twist',
  'Thermal',
  'SOS',
  'Without',
] as const;

export const BAG_3D_PANELS: ReadonlyArray<{ key: Bag3DPanelKey; label: string; labelAr: string }> = [
  { key: 'front', label: 'Front Panel', labelAr: 'الواجهة الأمامية' },
  { key: 'back', label: 'Back Panel', labelAr: 'الواجهة الخلفية' },
  { key: 'leftGusset', label: 'Left Gusset', labelAr: 'الجانب الأيسر' },
  { key: 'rightGusset', label: 'Right Gusset', labelAr: 'الجانب الأيمن' },
  { key: 'bottom', label: 'Bottom Base', labelAr: 'القاعدة السفلية' },
  { key: 'topFold', label: 'Top Fold / Lip', labelAr: 'الحافة العلوية' },
];

/**
 * Manufacturing compatibility matrix (8 bag types × 5 handle types) for PACKTEC machinery.
 */
export const BAG_HANDLE_COMPATIBILITY: Record<Bag3DBagType, readonly Bag3DHandleType[]> = {
  Bag: ['Flat', 'Twist', 'SOS', 'Without'],
  Flour: ['Without', 'SOS'],
  Sos: ['SOS', 'Without', 'Flat', 'Twist'],
  'V bottom': ['Without', 'Flat'],
  Envelope: ['Without'],
  Thermal: ['Thermal', 'Without'],
  Sheet: ['Without'],
  'P.bag': ['Flat', 'Twist', 'Without'],
};

export function isBagHandleCompatible(
  bagType: Bag3DBagType,
  handleType: Bag3DHandleType
): boolean {
  const allowed = BAG_HANDLE_COMPATIBILITY[bagType] || ['Without'];
  return allowed.includes(handleType);
}

export function getDefaultHandleForBagType(bagType: Bag3DBagType): Bag3DHandleType {
  return (BAG_HANDLE_COMPATIBILITY[bagType] || ['Without'])[0];
}

export function mapCsOrderBagTypeTo3D(rawBagType?: string, rawJobType?: string): Bag3DBagType {
  const s = `${rawBagType || ''} ${rawJobType || ''}`.toLowerCase();
  if (s.includes('flour')) return 'Flour';
  if (s.includes('sos')) return 'Sos';
  if (s.includes('v-bottom') || s.includes('v bottom') || s.includes('vbottom')) return 'V bottom';
  if (s.includes('envelope')) return 'Envelope';
  if (s.includes('thermal')) return 'Thermal';
  if (s.includes('sheet')) return 'Sheet';
  if (s.includes('p.bag') || s.includes('pbag') || s.includes('p bag')) return 'P.bag';
  return 'Bag';
}

export function mapCsOrderHandleTo3D(
  rawHandType?: string,
  bagType: Bag3DBagType = 'Bag'
): Bag3DHandleType {
  const s = (rawHandType || '').toLowerCase();
  let candidate: Bag3DHandleType = 'Without';
  if (s.includes('flat')) candidate = 'Flat';
  else if (s.includes('twist')) candidate = 'Twist';
  else if (s.includes('thermal')) candidate = 'Thermal';
  else if (s.includes('sos')) candidate = 'SOS';
  else if (s.includes('without') || s.includes('plain') || s === '-') candidate = 'Without';
  return isBagHandleCompatible(bagType, candidate)
    ? candidate
    : getDefaultHandleForBagType(bagType);
}

export function computeBagManufacturingSpecs(params: {
  bagType: Bag3DBagType;
  widthCm: number;
  gussetCm: number;
  lengthCm: number;
  sealingCm?: number;
  gsm: number;
}) {
  const w = Math.max(5, Number(params.widthCm) || 26);
  const g = params.bagType === 'Sheet' || params.bagType === 'Envelope'
    ? 0
    : Math.max(0, Number(params.gussetCm) || 0);
  const l = Math.max(8, Number(params.lengthCm) || 32);
  const sealing = Number.isFinite(Number(params.sealingCm)) ? Number(params.sealingCm) : 2;
  const gsm = Math.max(30, Number(params.gsm) || 80);

  const webWidthCm = params.bagType === 'Sheet' ? w : 2 * w + 2 * g + 2;
  const cylinderCm = l + sealing;
  const areaSqM = (webWidthCm / 100) * (cylinderCm / 100);
  const unitWeightGrams = Number((areaSqM * gsm).toFixed(2));

  return {
    webWidthCm: Number(webWidthCm.toFixed(1)),
    cylinderCm: Number(cylinderCm.toFixed(1)),
    unitWeightGrams,
  };
}
