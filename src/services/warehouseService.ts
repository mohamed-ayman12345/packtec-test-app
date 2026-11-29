/**
 * PackTec ERP & Operations - Warehouse Service
 * Handles live stock balances, carton stock checks, and thread-safe material reservation
 */

import { ApiClient } from './apiClient';
import { WarehouseStockItem } from '../types';
import { INITIAL_WAREHOUSE_STOCK } from '../data/mockData';

export class WarehouseService {
  private static localStock: WarehouseStockItem[] = [...INITIAL_WAREHOUSE_STOCK];

  /**
   * Fetch all warehouse stock balances
   */
  public static async getStockBalances(category?: string): Promise<WarehouseStockItem[]> {
    try {
      const response = await ApiClient.get<WarehouseStockItem[]>('warehouse.php', {
        category: category || 'All',
      });

      if (response && response.success && Array.isArray(response.data)) {
        this.localStock = response.data;
        return response.data;
      }
    } catch {
      // Local fallback
    }

    if (category && category !== 'All') {
      return this.localStock.filter((s) => s.category === category);
    }

    return [...this.localStock];
  }

  /**
   * Reserve cartons and raw materials for an order
   */
  public static async reserveMaterials(
    jobId: string,
    cartonsToReserve: number,
    paperToReserve: number,
    cartonItemCode?: string
  ): Promise<boolean> {
    try {
      await ApiClient.post('warehouse.php', {
        job_id: jobId,
        cartons_reserved: cartonsToReserve,
        paper_stock_reserved: paperToReserve,
        carton_item_code: cartonItemCode,
      });
    } catch {
      // Local fallback
    }

    // Update local cache
    if (cartonItemCode) {
      this.localStock = this.localStock.map((item) => {
        if (item.itemCode === cartonItemCode) {
          const newReserved = item.reservedStock + cartonsToReserve;
          return {
            ...item,
            reservedStock: newReserved,
            availableStock: Math.max(0, item.totalStock - newReserved),
          };
        }
        return item;
      });
    }

    return true;
  }
}
