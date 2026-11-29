/**
 * PackTec ERP & Operations - Local Data Store
 * Manages persistent storage (localStorage) so user-entered REAL data is preserved across refreshes,
 * and allows clearing all sample/mock data to start with a 100% clean slate.
 */

import { CSOrder, PlanningJob, WarehouseStockItem } from '../types';
import {
  INITIAL_CS_ORDERS,
  INITIAL_PLANNING_JOBS,
  INITIAL_WAREHOUSE_STOCK,
} from '../data/mockData';

const STORAGE_KEYS = {
  CLEAN_MODE: 'packtec_clean_mode',
  ORDERS: 'packtec_orders',
  PLANNING_JOBS: 'packtec_planning_jobs',
  WAREHOUSE_STOCK: 'packtec_warehouse_stock',
};

export class DataStore {
  /**
   * Check if user enabled clean / empty mode (no sample data)
   */
  public static isCleanMode(): boolean {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem(STORAGE_KEYS.CLEAN_MODE) === 'true';
  }

  /**
   * Enable 100% clean mode: wipe everything and start empty
   */
  public static setCleanMode(enabled: boolean) {
    if (typeof window === 'undefined') return;
    localStorage.setItem(STORAGE_KEYS.CLEAN_MODE, enabled ? 'true' : 'false');
    if (enabled) {
      localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify([]));
      localStorage.setItem(STORAGE_KEYS.PLANNING_JOBS, JSON.stringify([]));
      localStorage.setItem(STORAGE_KEYS.WAREHOUSE_STOCK, JSON.stringify([]));
    }
    // Dispatch event to notify components
    window.dispatchEvent(new Event('packtec_data_updated'));
  }

  /**
   * Get Orders (from localStorage or clean empty array)
   */
  public static getOrders(): CSOrder[] {
    if (typeof window === 'undefined') return INITIAL_CS_ORDERS;
    const isClean = this.isCleanMode();
    const stored = localStorage.getItem(STORAGE_KEYS.ORDERS);

    if (stored !== null) {
      try {
        return JSON.parse(stored);
      } catch {
        return [];
      }
    }

    if (isClean) {
      return [];
    }

    // First time default: save initial and return
    localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(INITIAL_CS_ORDERS));
    return [...INITIAL_CS_ORDERS];
  }

  /**
   * Save Orders to localStorage
   */
  public static saveOrders(orders: CSOrder[]) {
    if (typeof window === 'undefined') return;
    localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(orders));
    window.dispatchEvent(new Event('packtec_data_updated'));
  }

  /**
   * Add a single real order
   */
  public static addOrder(order: CSOrder) {
    const list = this.getOrders();
    const updated = [order, ...list];
    this.saveOrders(updated);

    // Also automatically create corresponding Planning Job so planner sees it!
    const planningJob: PlanningJob = {
      id: order.id,
      poNumber: order.po || order.pi || `PO-${order.id}`,
      customer: order.client,
      bagDescription: order.bagDescription || `${order.handType || 'Twist'},Bag,${order.brand || order.client},${order.width || 22}*${order.gast || 10}*${order.length || 28}`,
      qtyBags: order.bagsQuantity || order.orderQty || 25000,
      onHand: 0,
      producedQty: 0,
      scrapQty: 0,
      progressPercent: 0,
      jobOrderDate: order.date || new Date().toISOString().split('T')[0],
      deliveryType: (order.deliveryType as any) || 'Scheduled',
      deliveryDate: order.deliveryDate || new Date(Date.now() + 1000 * 60 * 60 * 24 * 14).toISOString().split('T')[0],
      deadline: order.deliveryDate || new Date(Date.now() + 1000 * 60 * 60 * 24 * 14).toISOString().split('T')[0],
      cylinder: String(order.cylinder || `${(Number(order.length) || 28) + (Number(order.sealing) || 2)}`),
      bagType: (order.jobType?.includes('Flour') ? 'Flour' : order.jobType?.includes('Flat') ? 'Bag' : 'Bag') as any,
      handColor: order.handColor || 'White',
      mrpPaperReady: false,
      mrpCartonReady: false,
      machine: 'Twist 1 Line',
      convertingMachine: 'Twist 1 Line',
      status: 'Unscheduled',
      productionStatus: 'Not Started',
      printStatus: order.internalPrint === 'No' ? 'OUT' : 'In House',
      isExternalPrinting: order.internalPrint === 'No',
      cartonWidth: order.cartonWidth || 40,
      cartonLength: order.cartonLength || 50,
      cartonHeight: order.cartonHeight || 35,
      cartonTolerance: order.cartonTolerance || 1.5,
      cartonsNeeded: Math.ceil((order.bagsQuantity || 25000) / (Number(order.bagsPerPack) || 500)),
      cartonsReserved: 0,
      cartonStockAvailable: 500,
      paperStockAvailable: 10,
      paperStockReserved: 0,
      materialReservationStatus: 'Not Reserved',
      isHighRisk: false,
    };
    this.addPlanningJob(planningJob);
  }

  /**
   * Get Planning Jobs
   */
  public static getPlanningJobs(): PlanningJob[] {
    if (typeof window === 'undefined') return INITIAL_PLANNING_JOBS;
    const isClean = this.isCleanMode();
    const stored = localStorage.getItem(STORAGE_KEYS.PLANNING_JOBS);

    if (stored !== null) {
      try {
        return JSON.parse(stored);
      } catch {
        return [];
      }
    }

    if (isClean) {
      return [];
    }

    localStorage.setItem(STORAGE_KEYS.PLANNING_JOBS, JSON.stringify(INITIAL_PLANNING_JOBS));
    return [...INITIAL_PLANNING_JOBS];
  }

  /**
   * Save Planning Jobs
   */
  public static savePlanningJobs(jobs: PlanningJob[]) {
    if (typeof window === 'undefined') return;
    localStorage.setItem(STORAGE_KEYS.PLANNING_JOBS, JSON.stringify(jobs));
    window.dispatchEvent(new Event('packtec_data_updated'));
  }

  /**
   * Add a single real planning job
   */
  public static addPlanningJob(job: PlanningJob) {
    const list = this.getPlanningJobs();
    const filtered = list.filter((j) => j.id !== job.id);
    const updated = [job, ...filtered];
    this.savePlanningJobs(updated);
  }

  /**
   * Get Warehouse Stock
   */
  public static getWarehouseStock(): WarehouseStockItem[] {
    if (typeof window === 'undefined') return INITIAL_WAREHOUSE_STOCK;
    const isClean = this.isCleanMode();
    const stored = localStorage.getItem(STORAGE_KEYS.WAREHOUSE_STOCK);

    if (stored !== null) {
      try {
        return JSON.parse(stored);
      } catch {
        return [];
      }
    }

    if (isClean) {
      return [];
    }

    localStorage.setItem(STORAGE_KEYS.WAREHOUSE_STOCK, JSON.stringify(INITIAL_WAREHOUSE_STOCK));
    return [...INITIAL_WAREHOUSE_STOCK];
  }

  /**
   * Save Warehouse Stock
   */
  public static saveWarehouseStock(stock: WarehouseStockItem[]) {
    if (typeof window === 'undefined') return;
    localStorage.setItem(STORAGE_KEYS.WAREHOUSE_STOCK, JSON.stringify(stock));
    window.dispatchEvent(new Event('packtec_data_updated'));
  }

  /**
   * Add a single real warehouse stock item
   */
  public static addStockItem(item: WarehouseStockItem) {
    const list = this.getWarehouseStock();
    const updated = [item, ...list.filter((s) => s.id !== item.id)];
    this.saveWarehouseStock(updated);
  }

  /**
   * Clear all data completely (Clean Slate)
   */
  public static clearAllData() {
    this.setCleanMode(true);
  }

  /**
   * Restore initial default sample data (if needed)
   */
  public static restoreDefaultData() {
    if (typeof window === 'undefined') return;
    localStorage.setItem(STORAGE_KEYS.CLEAN_MODE, 'false');
    localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(INITIAL_CS_ORDERS));
    localStorage.setItem(STORAGE_KEYS.PLANNING_JOBS, JSON.stringify(INITIAL_PLANNING_JOBS));
    localStorage.setItem(STORAGE_KEYS.WAREHOUSE_STOCK, JSON.stringify(INITIAL_WAREHOUSE_STOCK));
    window.dispatchEvent(new Event('packtec_data_updated'));
  }
}
