/**
 * PackTec ERP & Operations - Real-Time Types
 * Defines models for real-time polling / WebSocket events and toast notifications
 */

export type RealtimeEventType = 'new_order' | 'machine_status' | 'stock_alert';

export type MachineOperationalStatus =
  | 'Running'
  | 'Speed Adjusted'
  | 'Setup / Changeover'
  | 'Reel Finished'
  | 'Maintenance'
  | 'Idle';

export interface RealtimeOrderPayload {
  id: string; // Job Order No. e.g. "261255"
  client: string; // e.g. "El Ezaby Pharmacy"
  brand: string;
  qty: number;
  bagType: string;
  paperType: string;
  deliveryDate: string;
}

export interface RealtimeMachinePayload {
  machineId: string;
  machineName: string; // e.g. "Twist 5", "Slitter 1", "Flexo 4"
  type: 'Twist' | 'Flat' | 'SOS' | 'Flour' | 'Slitter' | 'Printing';
  oldStatus: MachineOperationalStatus;
  newStatus: MachineOperationalStatus;
  speedBpm?: number;
  utilizationPercent?: number;
  currentJobOrder?: string;
}

export interface RealtimeToastEvent {
  id: string;
  type: RealtimeEventType;
  timestamp: string;
  title: string;
  message: string;
  priority: 'normal' | 'high' | 'urgent';
  orderPayload?: RealtimeOrderPayload;
  machinePayload?: RealtimeMachinePayload;
  durationMs?: number;
}
