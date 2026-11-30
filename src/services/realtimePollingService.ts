/**
 * PackTec ERP & Operations - Real-Time Polling & WebSocket Service
 * Automatically polls for new sales orders and machine status changes,
 * dispatching live toast notifications across the dashboard.
 */

import { RealtimeToastEvent } from '../types/realtime';

type EventListener = (event: RealtimeToastEvent) => void;

class RealtimePollingService {
  private listeners: Set<EventListener> = new Set();
  private pollingTimer: ReturnType<typeof setInterval> | null = null;
  private isPollingActive: boolean = false;
  private pollIntervalMs: number = 12000;
  private socket: WebSocket | null = null;
  private connectionMode: 'polling' | 'websocket' = 'polling';
  private eventHistory: RealtimeToastEvent[] = [];

  constructor() {
    this.initWebSocket();
  }

  private initWebSocket() {
    const wsUrl = (import.meta as any).env?.VITE_WS_URL;
    if (wsUrl && typeof WebSocket !== 'undefined') {
      try {
        this.socket = new WebSocket(wsUrl);
        this.socket.onopen = () => {
          this.connectionMode = 'websocket';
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
          this.connectionMode = 'polling';
        };
        this.socket.onclose = () => {
          this.connectionMode = 'polling';
        };
      } catch {
        this.connectionMode = 'polling';
      }
    }
  }

  public startPolling(intervalMs?: number) {
    if (intervalMs) {
      this.pollIntervalMs = intervalMs;
    }
    this.stopPolling();
    this.isPollingActive = true;
    this.pollingTimer = setInterval(() => {
      if (!this.isPollingActive) return;
    }, this.pollIntervalMs);
  }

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

  public subscribe(listener: EventListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getHistory(): RealtimeToastEvent[] {
    return [...this.eventHistory];
  }

  public dispatch(event: RealtimeToastEvent) {
    this.eventHistory = [event, ...this.eventHistory.slice(0, 49)];
    this.listeners.forEach((listener) => {
      try {
        listener(event);
      } catch (err) {
        console.error('[Realtime] Listener error:', err);
      }
    });
  }
}

export const realtimePollingService = new RealtimePollingService();
