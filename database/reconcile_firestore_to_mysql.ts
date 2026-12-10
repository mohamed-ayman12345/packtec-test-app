/**
 * PACKTEC ERP — Read-Only Firestore-to-MySQL Audit & Reconciliation Utility
 * Safely inspects exported/live collections, detects duplicates, orphan references,
 * inconsistent Job Order identities, and inventory balance mismatches without deleting data.
 */

export interface ReconciliationIssue {
  severity: 'critical' | 'high' | 'medium';
  category: 'duplicate_job_order' | 'orphan_reference' | 'identity_mismatch' | 'inventory_mismatch';
  entity: string;
  id: string;
  details: string;
}

export interface ReconciliationReport {
  generatedAt: string;
  collectionsAudited: Record<string, number>;
  canonicalFieldMap: Record<string, { firestoreCollection: string; mysqlTable: string; primaryKey: string; jobOrderKey?: string }>;
  issues: ReconciliationIssue[];
  readyForCutover: boolean;
}

export const FIRESTORE_TO_MYSQL_MAP: ReconciliationReport['canonicalFieldMap'] = {
  users: { firestoreCollection: 'users', mysqlTable: 'users', primaryKey: 'id' },
  customers_orders: { firestoreCollection: 'csOrders', mysqlTable: 'orders', primaryKey: 'id', jobOrderKey: 'job_order_number' },
  planning_jobs: { firestoreCollection: 'planningJobs', mysqlTable: 'planning_jobs', primaryKey: 'id', jobOrderKey: 'job_order_number' },
  artwork_versions: { firestoreCollection: 'artworkVersions', mysqlTable: 'artwork_versions', primaryKey: 'id', jobOrderKey: 'job_order_number' },
  bag_3d_configs: { firestoreCollection: 'bag3dConfigs', mysqlTable: 'bag_3d_configs', primaryKey: 'id', jobOrderKey: 'job_order_number' },
  warehouses: { firestoreCollection: 'warehouses', mysqlTable: 'warehouses', primaryKey: 'id' },
  warehouse_items: { firestoreCollection: 'warehouseItems', mysqlTable: 'warehouse_items', primaryKey: 'id' },
  inventory_balances: { firestoreCollection: 'inventoryBalances', mysqlTable: 'inventory_balances', primaryKey: 'id' },
  inventory_transactions: { firestoreCollection: 'inventoryTransactions', mysqlTable: 'wms_inventory_transactions', primaryKey: 'id', jobOrderKey: 'job_order_number' },
  material_reservations: { firestoreCollection: 'materialReservations', mysqlTable: 'material_reservations', primaryKey: 'id', jobOrderKey: 'job_order_number' },
  goods_receipts: { firestoreCollection: 'goodsReceipts', mysqlTable: 'goods_receipts', primaryKey: 'id', jobOrderKey: 'job_order_number' },
  material_issues: { firestoreCollection: 'materialIssues', mysqlTable: 'goods_issues', primaryKey: 'id', jobOrderKey: 'job_order_number' },
  paper_reels: { firestoreCollection: 'paperReels', mysqlTable: 'paper_reels', primaryKey: 'id' },
  wip_inventory: { firestoreCollection: 'wipInventory', mysqlTable: 'wip_inventory', primaryKey: 'id', jobOrderKey: 'job_order_number' },
  production_receipts: { firestoreCollection: 'productionReceipts', mysqlTable: 'production_receipts', primaryKey: 'id', jobOrderKey: 'job_order_number' },
  finished_goods_deliveries: { firestoreCollection: 'finishedGoodsDeliveries', mysqlTable: 'finished_goods_deliveries', primaryKey: 'id', jobOrderKey: 'job_order_number' },
  quality_inspections: { firestoreCollection: 'qualityInspections', mysqlTable: 'quality_inspections', primaryKey: 'id', jobOrderKey: 'job_order_number' },
  quality_nonconformances: { firestoreCollection: 'qualityNonconformances', mysqlTable: 'quality_nonconformances', primaryKey: 'id', jobOrderKey: 'job_order_number' },
  quality_holds: { firestoreCollection: 'qualityHolds', mysqlTable: 'quality_holds', primaryKey: 'id', jobOrderKey: 'job_order_number' },
  quality_capas: { firestoreCollection: 'qualityCapas', mysqlTable: 'quality_capa', primaryKey: 'id', jobOrderKey: 'job_order_number' },
  quality_releases: { firestoreCollection: 'qualityReleases', mysqlTable: 'quality_releases', primaryKey: 'id', jobOrderKey: 'job_order_number' },
};

export function runReadOnlyReconciliationAudit(snapshot: {
  csOrders: Array<{ id: string; jobOrderNumber?: string }>;
  planningJobs: Array<{ id: string; csOrderId?: string; salesOrderId?: string; jobOrderNumber?: string }>;
  inventoryBalances: Array<{ id: string; warehouseId: string; itemId: string; onHandQty: number; reservedQty: number; qualityHoldQty: number; availableQty: number }>;
  inventoryTransactions: Array<{ id: string; warehouseId: string; itemId: string; qtyIn: number; qtyOut: number }>;
}): ReconciliationReport {
  const issues: ReconciliationIssue[] = [];
  const seenJobNumbers = new Map<string, string>();
  const orderIds = new Set(snapshot.csOrders.map((o) => o.id));

  for (const order of snapshot.csOrders) {
    const jon = String(order.jobOrderNumber || order.id).trim().toUpperCase();
    if (seenJobNumbers.has(jon)) {
      issues.push({
        severity: 'critical',
        category: 'duplicate_job_order',
        entity: 'csOrders',
        id: order.id,
        details: `Duplicate jobOrderNumber "${jon}" conflicts with Order "${seenJobNumbers.get(jon)}".`,
      });
    } else {
      seenJobNumbers.set(jon, order.id);
    }
  }

  for (const job of snapshot.planningJobs) {
    const parentId = job.csOrderId || job.salesOrderId;
    if (parentId && !orderIds.has(parentId)) {
      issues.push({
        severity: 'high',
        category: 'orphan_reference',
        entity: 'planningJobs',
        id: job.id,
        details: `PlanningJob "${job.id}" references missing CS/Sales Order "${parentId}".`,
      });
    }
    if (!job.jobOrderNumber) {
      issues.push({
        severity: 'medium',
        category: 'identity_mismatch',
        entity: 'planningJobs',
        id: job.id,
        details: `PlanningJob "${job.id}" is missing explicit canonical jobOrderNumber.`,
      });
    }
  }

  // Verify ledger sum vs balance onHandQty per (warehouseId, itemId)
  const ledgerNet = new Map<string, number>();
  for (const tx of snapshot.inventoryTransactions) {
    const key = `${tx.warehouseId}__${tx.itemId}`;
    ledgerNet.set(key, (ledgerNet.get(key) || 0) + (Number(tx.qtyIn) || 0) - (Number(tx.qtyOut) || 0));
  }

  for (const bal of snapshot.inventoryBalances) {
    const expectedAvail = Math.max(0, Number(bal.onHandQty) - Number(bal.reservedQty) - Number(bal.qualityHoldQty));
    if (Math.abs(expectedAvail - Number(bal.availableQty)) > 0.01) {
      issues.push({
        severity: 'high',
        category: 'inventory_mismatch',
        entity: 'inventoryBalances',
        id: bal.id,
        details: `Available qty mismatch on ${bal.id}: stored ${bal.availableQty} vs computed ${expectedAvail}.`,
      });
    }
    const net = ledgerNet.get(`${bal.warehouseId}__${bal.itemId}`);
    if (net !== undefined && Math.abs(net - Number(bal.onHandQty)) > 0.01) {
      issues.push({
        severity: 'high',
        category: 'inventory_mismatch',
        entity: 'inventoryBalances',
        id: bal.id,
        details: `Balance onHand (${bal.onHandQty}) differs from ledger net (${net.toFixed(3)}).`,
      });
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    collectionsAudited: {
      csOrders: snapshot.csOrders.length,
      planningJobs: snapshot.planningJobs.length,
      inventoryBalances: snapshot.inventoryBalances.length,
      inventoryTransactions: snapshot.inventoryTransactions.length,
    },
    canonicalFieldMap: FIRESTORE_TO_MYSQL_MAP,
    issues,
    readyForCutover: issues.filter((i) => i.severity === 'critical').length === 0,
  };
}
