import { UnitOfMeasureRecord, UomCode, WarehouseItemRecord } from '../types/warehouse';

export const DEFAULT_UOM_RECORDS: UnitOfMeasureRecord[] = [
  { id: 'UOM-KG', orgId: 'packtec', code: 'KG', name: 'Kilogram', dimension: 'Weight', baseUom: 'KG', factorToBase: 1, isSystemDefault: true, isActive: true },
  { id: 'UOM-TON', orgId: 'packtec', code: 'TON', name: 'Metric Ton', dimension: 'Weight', baseUom: 'KG', factorToBase: 1000, isSystemDefault: true, isActive: true },
  { id: 'UOM-GRAM', orgId: 'packtec', code: 'GRAM', name: 'Gram', dimension: 'Weight', baseUom: 'KG', factorToBase: 0.001, isSystemDefault: true, isActive: true },
  { id: 'UOM-REEL', orgId: 'packtec', code: 'REEL', name: 'Paper Reel', dimension: 'Packaging', baseUom: 'KG', factorToBase: 1, isSystemDefault: true, isActive: true },
  { id: 'UOM-SHEET', orgId: 'packtec', code: 'SHEET', name: 'Sheet', dimension: 'Count', baseUom: 'PCS', factorToBase: 1, isSystemDefault: true, isActive: true },
  { id: 'UOM-PCS', orgId: 'packtec', code: 'PCS', name: 'Pieces / Bags', dimension: 'Count', baseUom: 'PCS', factorToBase: 1, isSystemDefault: true, isActive: true },
  { id: 'UOM-CARTON', orgId: 'packtec', code: 'CARTON', name: 'Carton Box', dimension: 'Packaging', baseUom: 'PCS', factorToBase: 500, isSystemDefault: true, isActive: true },
  { id: 'UOM-PALLET', orgId: 'packtec', code: 'PALLET', name: 'Pallet', dimension: 'Packaging', baseUom: 'PCS', factorToBase: 10000, isSystemDefault: true, isActive: true },
  { id: 'UOM-LITER', orgId: 'packtec', code: 'LITER', name: 'Liter', dimension: 'Volume', baseUom: 'LITER', factorToBase: 1, isSystemDefault: true, isActive: true },
  { id: 'UOM-METER', orgId: 'packtec', code: 'METER', name: 'Meter', dimension: 'Length', baseUom: 'METER', factorToBase: 1, isSystemDefault: true, isActive: true },
];

/**
 * Normalizes a quantity from `fromUnit` into the item's `baseUnit`.
 * Respects item-specific altUnits (and item-specific reelWeightStdKg / cartonQty / qtyPerPallet),
 * falling back to configurable UOM registry factors.
 */
export function convertToBaseUnit(
  qty: number,
  fromUnit: UomCode,
  item?: Pick<WarehouseItemRecord, 'baseUnit' | 'altUnits' | 'reelWeightStdKg' | 'cartonQty' | 'qtyPerPallet'>,
  uomRegistry: UnitOfMeasureRecord[] = DEFAULT_UOM_RECORDS,
  explicitReelWeightKg?: number
): { qty: number; baseUnit: UomCode } {
  const numericQty = Number(qty) || 0;
  const targetUnit: UomCode = item?.baseUnit || fromUnit;
  if (fromUnit === targetUnit) {
    return { qty: roundInventoryQty(numericQty), baseUnit: targetUnit };
  }

  // 1. Check item-specific alternate unit mapping first
  const itemAlt = item?.altUnits?.find((u) => u.unit === fromUnit);
  if (itemAlt && itemAlt.factorToBase > 0) {
    return {
      qty: roundInventoryQty(numericQty * itemAlt.factorToBase),
      baseUnit: targetUnit,
    };
  }

  // 2. Variable reel weight override when converting REEL <-> KG/TON
  if (fromUnit === 'REEL' && (targetUnit === 'KG' || targetUnit === 'TON' || targetUnit === 'GRAM')) {
    const reelKg = explicitReelWeightKg || item?.reelWeightStdKg || 0;
    if (reelKg > 0) {
      const kgTotal = numericQty * reelKg;
      if (targetUnit === 'KG') return { qty: roundInventoryQty(kgTotal), baseUnit: 'KG' };
      if (targetUnit === 'TON') return { qty: roundInventoryQty(kgTotal / 1000), baseUnit: 'TON' };
      return { qty: roundInventoryQty(kgTotal * 1000), baseUnit: 'GRAM' };
    }
  }

  // 3. Item-level carton / pallet packing overrides when converting packaging <-> PCS
  if (targetUnit === 'PCS') {
    if (fromUnit === 'CARTON' && item?.cartonQty && item.cartonQty > 0) {
      return { qty: roundInventoryQty(numericQty * item.cartonQty), baseUnit: 'PCS' };
    }
    if (fromUnit === 'PALLET' && item?.qtyPerPallet && item.qtyPerPallet > 0) {
      const pcsPerPallet =
        item.cartonQty && item.cartonQty > 0 && item.qtyPerPallet < 100
          ? item.qtyPerPallet * item.cartonQty
          : item.qtyPerPallet;
      return { qty: roundInventoryQty(numericQty * pcsPerPallet), baseUnit: 'PCS' };
    }
  }

  if (targetUnit === 'CARTON' && fromUnit === 'PALLET' && item?.qtyPerPallet && item.qtyPerPallet > 0) {
    return { qty: roundInventoryQty(numericQty * item.qtyPerPallet), baseUnit: 'CARTON' };
  }

  // 4. Global UOM conversions (shared dimension e.g. Weight KG/TON/GRAM or Count)
  const fromDef = uomRegistry.find((u) => u.code === fromUnit) || DEFAULT_UOM_RECORDS.find((u) => u.code === fromUnit);
  const toDef = uomRegistry.find((u) => u.code === targetUnit) || DEFAULT_UOM_RECORDS.find((u) => u.code === targetUnit);

  if (fromDef && toDef && fromDef.baseUom === toDef.baseUom && toDef.factorToBase > 0) {
    const inDimensionBase = numericQty * fromDef.factorToBase;
    return {
      qty: roundInventoryQty(inDimensionBase / toDef.factorToBase),
      baseUnit: targetUnit,
    };
  }

  // Safe fallback if units are orthogonal without explicit conversion
  return { qty: roundInventoryQty(numericQty), baseUnit: targetUnit };
}

export function roundInventoryQty(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round(val * 10000) / 10000;
}

export function formatQty(val: number | undefined, unit?: string): string {
  const num = Number(val) || 0;
  const formatted = Number.isInteger(num)
    ? num.toLocaleString()
    : num.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  return unit ? `${formatted} ${unit}` : formatted;
}
