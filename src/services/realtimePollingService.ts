/**
 * PackTec ERP & Operations - Real-Time Polling & WebSocket Service
 * Automatically polls for new sales orders and machine status changes,
 * dispatching live toast notifications across the dashboard.
 */

import { RealtimeToastEvent, RealtimeOrderPayload, RealtimeMachinePayload } from '../types/realtime';

type EventListener = (event: RealtimeToastEvent) => void;

class RealtimePollingService {
  private listeners: Set<EventListener> = new Set();
  private pollingTimer: any = null;
  private isPollingActive: boolean = false; // Disabled by default for real user data testing
  private pollIntervalMs: number = 12000;
  private socket: WebSocket | null = null;
  private connectionMode: 'polling' | 'websocket' = 'polling';
  private eventHistory: RealtimeToastEvent[] = [];

  // Seed pool of potential realistic incoming sales orders
  private sampleClients = [
    { client: 'El Ezaby Pharmacy', brand: 'El Ezaby', bagType: 'Twist Bag 22*10*28', paper: 'White Kraft 80 GSM', baseQty: 40000 },
    { client: 'Carrefour Egypt', brand: 'Carrefour Bio', bagType: 'Flat Bag 26*12*35', paper: 'Brown Kraft 90 GSM', baseQty: 65000 },
    { client: 'Fresh Cuts Supermarket', brand: 'FRESH CUTS', bagType: 'Twist Bag 26*12*31', paper: 'White Kraft 100 GSM', baseQty: 30000 },
    { client: 'مطاحن شرق الدلتا', brand: 'Flour 5kg', bagType: 'Flour Bag 24*11*39', paper: 'Brown Kraft 80 GSM', baseQty: 80000 },
    { client: 'Spinneys Hypermarket', brand: 'Spinneys Deli', bagType: 'SOS Bag 18*08*24', paper: 'White Kraft 70 GSM', baseQty: 25000 },
    { client: 'Seoudi Supermarket', brand: 'Seoudi Gourmet', bagType: 'Twist Bag 32*14*42', paper: 'WTK Kraft 110 GSM', baseQty: 50000 },
  ];

  // Seed pool of machines and operational events
  private sampleMachines: Array<{ id: string; name: string; type: RealtimeMachinePayload['type'] }> = [
    { id: 'm-twist5', name: 'Twist 5 Line', type: 'Twist' },
    { id: 'm-twist1', name: 'Twist 1 Line', type: 'Twist' },
    { id: 'm-flat2', name: 'Flat 2 Line', type: 'Flat' },
    { id: 'm-sos1', name: 'SOS 1 Line', type: 'SOS' },
    { id: 'm-flour2', name: 'Flour 2 Line', type: 'Flour' },
    { id: 'm-slit1', name: 'Slitter 1 Jumbo', type: 'Slitter' },
    { id: 'm-flexo4', name: 'Flexo 4-Color Press', type: 'Printing' },
  ];

  constructor() {
    this.initWebSocketOrPolling();
  }

  private initWebSocketOrPolling() {
    // If WebSocket URL is provided in env, attempt connection
    const wsUrl = (import.meta as any).env?.VITE_WS_URL;
    if (wsUrl && typeof WebSocket !== 'undefined') {
      try {
        this.socket = new WebSocket(wsUrl);
        this.socket.onopen = () => {
          this.connectionMode = 'websocket';
          console.log('[Realtime] WebSocket connected to', wsUrl);
        };
        this.socket.onmessage = (msg) => {
          try {
            const data = JSON.parse(msg.data);
            if (data.type === 'new_order' || data.type === 'machine_status') {
              this.dispatch(data);
            }
          } catch (e) {
            console.error('[Realtime] WS message parse error', e);
          }
        };
        this.socket.onerror = () => {
          console.warn('[Realtime] WebSocket error, falling back to polling');
          this.startPolling();
        };
        this.socket.onclose = () => {
          this.startPolling();
        };
        return;
      } catch {
        this.startPolling();
      }
    } else {
      this.startPolling();
    }
  }

  /**
   * Start polling interval
   */
  public startPolling(intervalMs?: number) {
    if (intervalMs) {
      this.pollIntervalMs = intervalMs;
    }
    this.isPollingActive = true;
    this.stopPolling();

    this.pollingTimer = setInterval(() => {
      if (!this.isPollingActive) return;
      this.pollOnce();
    }, this.pollIntervalMs);
  }

  /**
   * Stop or pause polling
   */
  public stopPolling() {
    if (this.pollingTimer) {
      clearInterval(this.pollingTimer);
      this.pollingTimer = null;
    }
  }

  public setPollingActive(active: boolean) {
    this.isPollingActive = active;
    if (active) {
      this.startPolling();
    } else {
      this.stopPolling();
    }
  }

  public isPolling(): boolean {
    return this.isPollingActive;
  }

  public getConnectionMode(): 'polling' | 'websocket' {
    return this.connectionMode;
  }

  public getPollInterval(): number {
    return this.pollIntervalMs;
  }

  public setPollInterval(ms: number) {
    this.pollIntervalMs = ms;
    if (this.isPollingActive) {
      this.startPolling(ms);
    }
  }

  /**
   * Subscribe to real-time events
   */
  public subscribe(listener: EventListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getHistory(): RealtimeToastEvent[] {
    return [...this.eventHistory];
  }

  private dispatch(event: RealtimeToastEvent) {
    this.eventHistory = [event, ...this.eventHistory.slice(0, 49)];
    this.listeners.forEach((listener) => {
      try {
        listener(event);
      } catch (err) {
        console.error('[Realtime] Listener error:', err);
      }
    });
  }

  /**
   * Perform single polling cycle
   */
  public async pollOnce() {
    // 60% probability of an event on each poll cycle to avoid spamming
    if (Math.random() < 0.45) return;

    // Alternate between new sales order and machine status update
    const isOrder = Math.random() > 0.5;
    if (isOrder) {
      this.triggerMockNewOrder();
    } else {
      this.triggerMockMachineChange();
    }
  }

  /**
   * Trigger / simulate incoming new Sales Order
   */
  public triggerMockNewOrder(customPayload?: Partial<RealtimeOrderPayload>): RealtimeToastEvent {
    const randomPick = this.sampleClients[Math.floor(Math.random() * this.sampleClients.length)];
    const orderId = customPayload?.id || `26${Math.floor(1260 + Math.random() * 500)}`;
    const qty = customPayload?.qty || randomPick.baseQty + Math.floor(Math.random() * 15000);

    const orderPayload: RealtimeOrderPayload = {
      id: orderId,
      client: customPayload?.client || randomPick.client,
      brand: customPayload?.brand || randomPick.brand,
      qty,
      bagType: customPayload?.bagType || randomPick.bagType,
      paperType: customPayload?.paperType || randomPick.paper,
      deliveryDate:
        customPayload?.deliveryDate ||
        new Date(Date.now() + 1000 * 60 * 60 * 24 * 14).toISOString().split('T')[0],
    };

    const event: RealtimeToastEvent = {
      id: `ev-ord-${Date.now()}`,
      type: 'new_order',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      title: `New Sales Order #${orderId}`,
      message: `${orderPayload.client} placed an order for ${qty.toLocaleString()} pcs (${orderPayload.bagType}).`,
      priority: qty > 50000 ? 'high' : 'normal',
      orderPayload,
      durationMs: 7000,
    };

    this.dispatch(event);
    return event;
  }

  /**
   * Trigger / simulate machine status change
   */
  public triggerMockMachineChange(customPayload?: Partial<RealtimeMachinePayload>): RealtimeToastEvent {
    const randomMachine = this.sampleMachines[Math.floor(Math.random() * this.sampleMachines.length)];
    const statuses = [
      { status: 'Running', msg: 'running at optimal speed', speed: 450, priority: 'normal' as const },
      { status: 'Speed Adjusted', msg: 'speed tuned to 420 bpm for heavier 120 GSM kraft', speed: 420, priority: 'normal' as const },
      { status: 'Reel Finished', msg: 'parent reel consumed. Splicing next jumbo roll', speed: 0, priority: 'high' as const },
      { status: 'Setup / Changeover', msg: 'converting cylinder changeover in progress for size change', speed: 0, priority: 'normal' as const },
      { status: 'Maintenance', msg: 'scheduled lubrication and knife blade inspection', speed: 0, priority: 'urgent' as const },
    ];

    const pick = statuses[Math.floor(Math.random() * statuses.length)];

    const machinePayload: RealtimeMachinePayload = {
      machineId: customPayload?.machineId || randomMachine.id,
      machineName: customPayload?.machineName || randomMachine.name,
      type: customPayload?.type || randomMachine.type,
      oldStatus: 'Running',
      newStatus: (customPayload?.newStatus as any) || pick.status,
      speedBpm: customPayload?.speedBpm ?? pick.speed,
      utilizationPercent: Math.floor(75 + Math.random() * 23),
      currentJobOrder: `EX261${Math.floor(920 + Math.random() * 30)}`,
    };

    const event: RealtimeToastEvent = {
      id: `ev-mac-${Date.now()}`,
      type: 'machine_status',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      title: `Machine Alert: ${machinePayload.machineName}`,
      message: `Status updated to [${machinePayload.newStatus}]: ${pick.msg}.`,
      priority: pick.priority,
      machinePayload,
      durationMs: 6500,
    };

    this.dispatch(event);
    return event;
  }
}

export const realtimePollingService = new RealtimePollingService();
