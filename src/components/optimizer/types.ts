export interface ContainerProfile {
  id: string;
  name: string;
  L: number; // Length in cm
  W: number; // Width in cm
  H: number; // Height in cm
  cbm: number; // Volume in CBM
  maxKg: number; // Max payload weight in kg
  freightCost: number; // Base shipping freight cost in USD
  color?: string;
}

export interface OrderItemSKU {
  id: string;
  name: string;
  l: number; // Length in cm
  w: number; // Width in cm
  h: number; // Height in cm
  weight: number; // Weight in kg
  qty: number;
  allowedRots: [boolean, boolean, boolean, boolean, boolean, boolean]; // 6 rotations
  lock: 'none' | 'full' | 'partial';
  lockQty: number;
  maxStackWeight?: number; // Maximum kg that can be placed on top of this SKU
  fragile?: boolean;
  color?: number;
  previewRotIdx?: number;
}

export interface PlacedBox {
  id: string;
  skuId: string;
  name: string;
  x: number; // cm, center coordinate along Length
  y: number; // cm, center coordinate along Height
  z: number; // cm, center coordinate along Width
  bw: number; // Placed width/depth along X (length)
  bh: number; // Placed height along Y
  bd: number; // Placed width along Z
  weight: number;
  wall: number;
  index: number;
  color: number;
  stackingWeightOnTop: number;
  isOverloaded: boolean;
  isCustomMoved?: boolean;
}

export interface PalletConfig {
  enabled: boolean;
  L: number; // cm (default 120)
  W: number; // cm (default 80)
  H: number; // cm (default 15)
  weightKg: number; // weight of empty pallet (default 22 kg)
}

export interface CenterOfGravity {
  x: number; // cm from front/back
  y: number; // cm from floor
  z: number; // cm from left/right
  xPct: number; // % of container length (ideal is 50%)
  yPct: number; // % of container height
  zPct: number; // % of container width (ideal is 50%)
  leftWeightKg: number;
  rightWeightKg: number;
  frontWeightKg: number;
  backWeightKg: number;
  lrDiffPct: number;
  fbDiffPct: number;
  lrStatus: 'balanced' | 'slight_tilt' | 'imbalanced';
  fbStatus: 'balanced' | 'slight_tilt' | 'imbalanced';
  kingpinKg: number; // weight on front tractor fifth wheel
  tandemAxleKg: number; // weight on rear trailer axles
}

export interface SkuSummaryItem {
  skuId: string;
  name: string;
  color: number;
  loaded: number;
  total: number;
  volCbm: number;
  pct: number;
  weightKg: number;
  allocatedFreightCost: number;
  costPerUnit: number;
}

export interface PackedPlanResult {
  container: ContainerProfile;
  totalPlaced: number;
  totalVolCbm: number;
  containerVolCbm: number;
  utilizationPct: number;
  totalWeightKg: number;
  maxWeightKg: number;
  totalWalls: number;
  placedBoxes: PlacedBox[];
  skuSummary: SkuSummaryItem[];
  cog: CenterOfGravity;
  financials: {
    freightCost: number;
    usedCbm: number;
    emptyCbm: number;
    emptyCostUSD: number;
    costPerCbmUSD: number;
    costPerKgUSD: number;
  };
  recommendation?: {
    suggestedContainerId: string;
    suggestedContainerName: string;
    costSavingsUSD: number;
    reason: string;
  };
  palletConfig: PalletConfig;
  allowDepthMix: boolean;
  timestamp: string;
}

export interface ContainerOptimizerProps {
  containersData?: ContainerProfile[];
  orderItems?: OrderItemSKU[];
  onSavePlan?: (planData: PackedPlanResult) => void;
  onBack?: () => void;
  initialContainerType?: string;
  theme?: 'dark' | 'light';
}
