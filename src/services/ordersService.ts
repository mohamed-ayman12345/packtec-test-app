/**
 * PackTec ERP & Operations - Orders Service
 * Decoupled business logic for Customer Service & Sales Orders
 */

import { ApiClient } from './apiClient';
import { CSOrder } from '../types';
import { INITIAL_CS_ORDERS } from '../data/mockData';

export class OrdersService {
  private static localOrders: CSOrder[] = [...INITIAL_CS_ORDERS];

  /**
   * Fetch all orders with optional search and status filtering
   */
  public static async getOrders(filters?: { search?: string; status?: string }): Promise<CSOrder[]> {
    try {
      const response = await ApiClient.get<CSOrder[]>('orders.php', {
        search: filters?.search || '',
        status: filters?.status || '',
      });

      if (response && response.success && Array.isArray(response.data)) {
        this.localOrders = response.data;
        return response.data;
      }
    } catch {
      // Fallback to local store if PHP backend is not yet started
    }

    // Filter local store
    let result = [...this.localOrders];
    if (filters?.search) {
      const q = filters.search.toLowerCase();
      result = result.filter(
        (o) =>
          o.id.toLowerCase().includes(q) ||
          o.client.toLowerCase().includes(q) ||
          (o.brand || '').toLowerCase().includes(q)
      );
    }
    return result;
  }

  /**
   * Create new CS Order with mandatory carton dimensions validation
   */
  public static async createOrder(order: Partial<CSOrder>): Promise<CSOrder> {
    // Client-side validation per Planning Requirements Section 4 & 5
    const width = Number(order.cartonWidth) || 0;
    const length = Number(order.cartonLength) || 0;
    const height = Number(order.cartonHeight) || 0;

    if (width <= 0 || length <= 0 || height <= 0) {
      throw new Error(
        'Carton dimensions (Width, Length, Height) are mandatory before submitting order to Planning.'
      );
    }

    const newOrder: CSOrder = {
      ...(order as CSOrder),
      id: order.id || `26${Math.floor(1250 + Math.random() * 8000)}`,
      date: order.date || new Date().toISOString().split('T')[0],
      cartonWidth: width,
      cartonLength: length,
      cartonHeight: height,
      cartonTolerance: order.cartonTolerance || 1.5,
      cartonDimension: `${length}x${width}x${height} cm`,
      csRevised: true,
      artwork: false,
      mrp: false,
      printStatus: order.printStatus || 'In House',
    };

    try {
      const response = await ApiClient.post<{ id: string }>('orders.php', newOrder);
      if (response && response.success) {
        newOrder.id = response.data.id || newOrder.id;
      }
    } catch {
      // Offline fallback
    }

    this.localOrders.unshift(newOrder);
    return newOrder;
  }

  /**
   * Fast approve a specific order stage (cs, artwork, mrp)
   */
  public static async approveStage(orderId: string, stage: 'cs' | 'artwork' | 'mrp'): Promise<CSOrder | null> {
    const payload: Record<string, any> = { id: orderId };
    if (stage === 'cs') payload.cs_revised = true;
    if (stage === 'artwork') payload.artwork = true;
    if (stage === 'mrp') payload.mrp = true;

    try {
      await ApiClient.put('orders.php', payload);
    } catch {
      // Local fallback
    }

    this.localOrders = this.localOrders.map((o) => {
      if (o.id !== orderId) return o;
      if (stage === 'cs') return { ...o, csRevised: true, revisedBy: 'CS Lead' };
      if (stage === 'artwork') return { ...o, artwork: true, designStatus: 'Repeat Arrived' };
      if (stage === 'mrp') return { ...o, mrp: true };
      return o;
    });

    return this.localOrders.find((o) => o.id === orderId) || null;
  }
}
