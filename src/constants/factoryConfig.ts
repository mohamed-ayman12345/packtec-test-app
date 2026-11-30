import { Machine } from '../types';

export interface MachineDefinition {
  id: string;
  name: string;
  type: Machine['type'];
  category: 'Converting' | 'Printing';
  dailyCapacityPcs: number;
  capacityLabel: string;
  speedPcsHour?: number;
  speedMpm?: number;
  minBagWidth?: number;
  maxBagWidth?: number;
  minGusset?: number;
  maxGusset?: number;
  minLength?: number;
  maxLength?: number;
  minGsm?: number;
  maxGsm?: number;
  maxColors?: number;
  onlinePrint?: boolean;
  notes?: string;
  isCustom?: boolean;
}

export function formatCapacityLabel(dailyCapacityPcs: number): string {
  if (dailyCapacityPcs >= 1_000_000) {
    const val = dailyCapacityPcs / 1_000_000;
    return `${Number.isInteger(val) ? val.toFixed(1) : val.toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (dailyCapacityPcs >= 1_000) {
    const val = dailyCapacityPcs / 1_000;
    return `${val.toFixed(1).replace(/\.0$/, '')}K`;
  }
  return String(Math.round(dailyCapacityPcs));
}

export function normalizeMachineCategory(type: Machine['type']): 'Twist' | 'Flat' | 'Thermal' | 'SOS' {
  if (type === 'Flour' || type === 'Vbottom' || type === 'Banana' || type === 'SOS') {
    return 'SOS';
  }
  if (type === 'Flat') return 'Flat';
  if (type === 'Thermal') return 'Thermal';
  return 'Twist';
}

export const PRINTING_MACHINE_NAMES = ['Ekova2', 'Ekova3', 'HSR', 'KPA1-XG', 'KPA2-XD', 'Somtac'];

export const MACHINE_DEFINITIONS: MachineDefinition[] = [
  // Converting: Twist Lines: 1, 2, 3, 4, 5, 6, 8, 9, 10, 11
  { id: 'm-twist1', name: 'Twist1', type: 'Twist', category: 'Converting', dailyCapacityPcs: 880000, capacityLabel: '880K', speedPcsHour: 7500, minBagWidth: 14, maxBagWidth: 32, minGusset: 6, maxGusset: 18, minLength: 20, maxLength: 42, minGsm: 60, maxGsm: 120, onlinePrint: true },
  { id: 'm-twist2', name: 'Twist2', type: 'Twist', category: 'Converting', dailyCapacityPcs: 378000, capacityLabel: '378K', speedPcsHour: 8000, minBagWidth: 14, maxBagWidth: 32, minGusset: 6, maxGusset: 18, minLength: 20, maxLength: 42, minGsm: 60, maxGsm: 120, onlinePrint: false },
  { id: 'm-twist3', name: 'Twist3', type: 'Twist', category: 'Converting', dailyCapacityPcs: 850000, capacityLabel: '850K', speedPcsHour: 9000, minBagWidth: 16, maxBagWidth: 35, minGusset: 7, maxGusset: 20, minLength: 22, maxLength: 45, minGsm: 65, maxGsm: 125, onlinePrint: true },
  { id: 'm-twist4', name: 'Twist4', type: 'Twist', category: 'Converting', dailyCapacityPcs: 890000, capacityLabel: '890K', speedPcsHour: 10000, minBagWidth: 18, maxBagWidth: 40, minGusset: 8, maxGusset: 22, minLength: 22, maxLength: 48, minGsm: 70, maxGsm: 130, onlinePrint: true },
  { id: 'm-twist5', name: 'Twist5', type: 'Twist', category: 'Converting', dailyCapacityPcs: 3100000, capacityLabel: '3.1M', speedPcsHour: 11000, minBagWidth: 18, maxBagWidth: 45, minGusset: 8, maxGusset: 24, minLength: 24, maxLength: 52, minGsm: 70, maxGsm: 140, onlinePrint: true },
  { id: 'm-twist6', name: 'Twist6', type: 'Twist', category: 'Converting', dailyCapacityPcs: 620000, capacityLabel: '620K', speedPcsHour: 7500, minBagWidth: 16, maxBagWidth: 35, minGusset: 7, maxGusset: 18, minLength: 22, maxLength: 45, minGsm: 60, maxGsm: 120, onlinePrint: false },
  { id: 'm-twist8', name: 'Twist8', type: 'Twist', category: 'Converting', dailyCapacityPcs: 2500000, capacityLabel: '2.5M', speedPcsHour: 10500, minBagWidth: 18, maxBagWidth: 45, minGusset: 8, maxGusset: 24, minLength: 24, maxLength: 52, minGsm: 70, maxGsm: 135, onlinePrint: true },
  { id: 'm-twist9', name: 'Twist9', type: 'Twist', category: 'Converting', dailyCapacityPcs: 750000, capacityLabel: '750K', speedPcsHour: 8500, minBagWidth: 16, maxBagWidth: 36, minGusset: 8, maxGusset: 20, minLength: 22, maxLength: 46, minGsm: 65, maxGsm: 125, onlinePrint: true },
  { id: 'm-twist10', name: 'Twist10', type: 'Twist', category: 'Converting', dailyCapacityPcs: 1400000, capacityLabel: '1.4M', speedPcsHour: 9500, minBagWidth: 18, maxBagWidth: 40, minGusset: 8, maxGusset: 22, minLength: 22, maxLength: 48, minGsm: 70, maxGsm: 130, onlinePrint: true },
  { id: 'm-twist11', name: 'Twist11', type: 'Twist', category: 'Converting', dailyCapacityPcs: 453600, capacityLabel: '453.6K', speedPcsHour: 7000, minBagWidth: 14, maxBagWidth: 32, minGusset: 6, maxGusset: 18, minLength: 20, maxLength: 42, minGsm: 60, maxGsm: 115, onlinePrint: false },

  // Converting: Flat Lines: 1, 2, 3, 4, 5, 6, 7
  { id: 'm-flat1', name: 'Flat1', type: 'Flat', category: 'Converting', dailyCapacityPcs: 900000, capacityLabel: '900K', speedPcsHour: 9000, minBagWidth: 16, maxBagWidth: 40, minGusset: 8, maxGusset: 22, minLength: 22, maxLength: 46, minGsm: 65, maxGsm: 125, onlinePrint: true },
  { id: 'm-flat2', name: 'Flat2', type: 'Flat', category: 'Converting', dailyCapacityPcs: 950000, capacityLabel: '950K', speedPcsHour: 9500, minBagWidth: 16, maxBagWidth: 40, minGusset: 8, maxGusset: 22, minLength: 22, maxLength: 46, minGsm: 65, maxGsm: 125, onlinePrint: true },
  { id: 'm-flat3', name: 'Flat3', type: 'Flat', category: 'Converting', dailyCapacityPcs: 900000, capacityLabel: '900K', speedPcsHour: 9000, minBagWidth: 16, maxBagWidth: 38, minGusset: 8, maxGusset: 20, minLength: 22, maxLength: 45, minGsm: 65, maxGsm: 120, onlinePrint: true },
  { id: 'm-flat4', name: 'Flat4', type: 'Flat', category: 'Converting', dailyCapacityPcs: 1000000, capacityLabel: '1.0M', speedPcsHour: 9500, minBagWidth: 16, maxBagWidth: 40, minGusset: 8, maxGusset: 22, minLength: 22, maxLength: 48, minGsm: 65, maxGsm: 125, onlinePrint: true },
  { id: 'm-flat5', name: 'Flat5', type: 'Flat', category: 'Converting', dailyCapacityPcs: 1800000, capacityLabel: '1.8M', speedPcsHour: 10500, minBagWidth: 18, maxBagWidth: 45, minGusset: 8, maxGusset: 24, minLength: 24, maxLength: 50, minGsm: 70, maxGsm: 135, onlinePrint: true },
  { id: 'm-flat6', name: 'Flat6', type: 'Flat', category: 'Converting', dailyCapacityPcs: 2000000, capacityLabel: '2.0M', speedPcsHour: 11000, minBagWidth: 18, maxBagWidth: 45, minGusset: 8, maxGusset: 24, minLength: 24, maxLength: 52, minGsm: 70, maxGsm: 140, onlinePrint: true },
  { id: 'm-flat7', name: 'Flat7', type: 'Flat', category: 'Converting', dailyCapacityPcs: 1100000, capacityLabel: '1.1M', speedPcsHour: 9500, minBagWidth: 16, maxBagWidth: 42, minGusset: 8, maxGusset: 22, minLength: 22, maxLength: 48, minGsm: 65, maxGsm: 130, onlinePrint: true },

  // Converting: SOS Lines: Flour 1..5, Banana 1..2, Vbottom 1..3, Grant, Pbag, Somtac_Env
  { id: 'm-flour1', name: 'Flour1', type: 'Flour', category: 'Converting', dailyCapacityPcs: 907200, capacityLabel: '907.2K', speedPcsHour: 6000, minBagWidth: 10, maxBagWidth: 32, minGusset: 6, maxGusset: 16, minLength: 18, maxLength: 40, minGsm: 50, maxGsm: 110, onlinePrint: true },
  { id: 'm-flour2', name: 'Flour2', type: 'Flour', category: 'Converting', dailyCapacityPcs: 850000, capacityLabel: '850K', speedPcsHour: 6000, minBagWidth: 10, maxBagWidth: 32, minGusset: 6, maxGusset: 16, minLength: 18, maxLength: 40, minGsm: 50, maxGsm: 110, onlinePrint: true },
  { id: 'm-flour3', name: 'Flour3', type: 'Flour', category: 'Converting', dailyCapacityPcs: 850000, capacityLabel: '850K', speedPcsHour: 6000, minBagWidth: 10, maxBagWidth: 32, minGusset: 6, maxGusset: 16, minLength: 18, maxLength: 40, minGsm: 50, maxGsm: 110, onlinePrint: false },
  { id: 'm-flour4', name: 'Flour4', type: 'Flour', category: 'Converting', dailyCapacityPcs: 800000, capacityLabel: '800K', speedPcsHour: 5800, minBagWidth: 10, maxBagWidth: 32, minGusset: 6, maxGusset: 16, minLength: 18, maxLength: 40, minGsm: 50, maxGsm: 105, onlinePrint: false },
  { id: 'm-flour5', name: 'Flour5', type: 'Flour', category: 'Converting', dailyCapacityPcs: 755200, capacityLabel: '755.2K', speedPcsHour: 5500, minBagWidth: 10, maxBagWidth: 30, minGusset: 6, maxGusset: 15, minLength: 18, maxLength: 38, minGsm: 45, maxGsm: 100, onlinePrint: false },
  { id: 'm-banana1', name: 'Banana1', type: 'Banana', category: 'Converting', dailyCapacityPcs: 331600, capacityLabel: '331.6K', speedPcsHour: 4500, minBagWidth: 12, maxBagWidth: 36, minGusset: 8, maxGusset: 20, minLength: 20, maxLength: 44, minGsm: 50, maxGsm: 110, onlinePrint: false },
  { id: 'm-banana2', name: 'Banana2', type: 'Banana', category: 'Converting', dailyCapacityPcs: 350000, capacityLabel: '350K', speedPcsHour: 4800, minBagWidth: 12, maxBagWidth: 36, minGusset: 8, maxGusset: 20, minLength: 20, maxLength: 44, minGsm: 50, maxGsm: 110, onlinePrint: false },
  { id: 'm-vbottom1', name: 'Vbottom1', type: 'Vbottom', category: 'Converting', dailyCapacityPcs: 956200, capacityLabel: '956.2K', speedPcsHour: 6500, minBagWidth: 10, maxBagWidth: 35, minGusset: 4, maxGusset: 14, minLength: 18, maxLength: 42, minGsm: 40, maxGsm: 95, onlinePrint: true },
  { id: 'm-vbottom2', name: 'Vbottom2', type: 'Vbottom', category: 'Converting', dailyCapacityPcs: 1200000, capacityLabel: '1.2M', speedPcsHour: 7000, minBagWidth: 10, maxBagWidth: 38, minGusset: 4, maxGusset: 14, minLength: 18, maxLength: 45, minGsm: 40, maxGsm: 95, onlinePrint: true },
  { id: 'm-vbottom3', name: 'Vbottom3', type: 'Vbottom', category: 'Converting', dailyCapacityPcs: 1100000, capacityLabel: '1.1M', speedPcsHour: 6800, minBagWidth: 10, maxBagWidth: 38, minGusset: 4, maxGusset: 14, minLength: 18, maxLength: 45, minGsm: 40, maxGsm: 95, onlinePrint: true },
  { id: 'm-grant', name: 'Grant', type: 'SOS', category: 'Converting', dailyCapacityPcs: 700000, capacityLabel: '700K', speedPcsHour: 6000, minBagWidth: 12, maxBagWidth: 36, minGusset: 6, maxGusset: 18, minLength: 20, maxLength: 45, minGsm: 50, maxGsm: 115, onlinePrint: true },
  { id: 'm-pbag', name: 'Pbag', type: 'SOS', category: 'Converting', dailyCapacityPcs: 650000, capacityLabel: '650K', speedPcsHour: 5500, minBagWidth: 14, maxBagWidth: 35, minGusset: 6, maxGusset: 16, minLength: 20, maxLength: 44, minGsm: 55, maxGsm: 110, onlinePrint: false },
  { id: 'm-somtac-env', name: 'Somtac_Env', type: 'SOS', category: 'Converting', dailyCapacityPcs: 500000, capacityLabel: '500K', speedPcsHour: 5000, minBagWidth: 12, maxBagWidth: 35, minGusset: 0, maxGusset: 12, minLength: 16, maxLength: 42, minGsm: 50, maxGsm: 120, onlinePrint: true },

  // Converting: Thermal Lines: 1, 2
  { id: 'm-thermal1', name: 'Thermal1', type: 'Thermal', category: 'Converting', dailyCapacityPcs: 346400, capacityLabel: '346.4K', speedPcsHour: 5000, minBagWidth: 20, maxBagWidth: 85, minGusset: 0, maxGusset: 18, minLength: 14, maxLength: 70, minGsm: 45, maxGsm: 100, onlinePrint: false },
  { id: 'm-thermal2', name: 'Thermal2', type: 'Thermal', category: 'Converting', dailyCapacityPcs: 350000, capacityLabel: '350K', speedPcsHour: 5000, minBagWidth: 20, maxBagWidth: 85, minGusset: 0, maxGusset: 18, minLength: 14, maxLength: 70, minGsm: 45, maxGsm: 100, onlinePrint: false },

  // Printing Lines: Ekova2, Ekova3, HSR, KPA1-XG, KPA2-XD, Somtac
  { id: 'p-ekova2', name: 'Ekova2', type: 'Printing', category: 'Printing', dailyCapacityPcs: 220000, capacityLabel: '220K m', speedPcsHour: 18000, speedMpm: 250, minBagWidth: 30, maxBagWidth: 130, minGsm: 40, maxGsm: 140, maxColors: 8, onlinePrint: true },
  { id: 'p-ekova3', name: 'Ekova3', type: 'Printing', category: 'Printing', dailyCapacityPcs: 220000, capacityLabel: '220K m', speedPcsHour: 18000, speedMpm: 250, minBagWidth: 30, maxBagWidth: 130, minGsm: 40, maxGsm: 140, maxColors: 8, onlinePrint: true },
  { id: 'p-hsr', name: 'HSR', type: 'Printing', category: 'Printing', dailyCapacityPcs: 160000, capacityLabel: '160K m', speedPcsHour: 14000, speedMpm: 200, minBagWidth: 30, maxBagWidth: 120, minGsm: 40, maxGsm: 130, maxColors: 6, onlinePrint: true },
  { id: 'p-kpa1-xg', name: 'KPA1-XG', type: 'Printing', category: 'Printing', dailyCapacityPcs: 140000, capacityLabel: '140K m', speedPcsHour: 12000, speedMpm: 180, minBagWidth: 25, maxBagWidth: 110, minGsm: 40, maxGsm: 120, maxColors: 4, onlinePrint: true },
  { id: 'p-kpa2-xd', name: 'KPA2-XD', type: 'Printing', category: 'Printing', dailyCapacityPcs: 140000, capacityLabel: '140K m', speedPcsHour: 12000, speedMpm: 180, minBagWidth: 25, maxBagWidth: 110, minGsm: 40, maxGsm: 120, maxColors: 4, onlinePrint: true },
  { id: 'p-somtac', name: 'Somtac', type: 'Printing', category: 'Printing', dailyCapacityPcs: 130000, capacityLabel: '130K m', speedPcsHour: 11000, speedMpm: 160, minBagWidth: 25, maxBagWidth: 105, minGsm: 40, maxGsm: 120, maxColors: 4, onlinePrint: true },
];

export const CONVERTING_MACHINES_LIST = MACHINE_DEFINITIONS
  .filter((m) => m.category === 'Converting')
  .map((m) => ({
    id: m.name,
    name: m.name,
    type: m.type,
    speedPcsHour: m.speedPcsHour || 6000,
    maxBagWidth: m.maxBagWidth || 35,
  }));

export const SLITTING_MACHINES_LIST = [
  { id: 'Slitter 1', name: 'Slitter Rewinder Alpha 1', type: 'Slitter', maxWebWidth: 160, maxSpeedMpm: 450, status: 'Ready' as const, operator: 'Shift Crew' },
  { id: 'Slitter 2', name: 'Slitter Rewinder Beta 2', type: 'Slitter', maxWebWidth: 140, maxSpeedMpm: 400, status: 'Ready' as const, operator: 'Shift Crew' },
  { id: 'Rewinder 1', name: 'High-Precision Core Rewinder', type: 'Rewinder', maxWebWidth: 120, maxSpeedMpm: 350, status: 'Standby' as const, operator: 'Shift Crew' },
];
