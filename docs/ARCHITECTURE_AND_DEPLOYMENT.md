# PACKTEC ERP — Architecture & Deployment Guide

## 1. Core Architectural Guarantees

1. **Single Warehouse Source of Truth (`WarehouseSystemView`)**:
   - The legacy duplicate `'warehouse'` dashboard tab has been removed from navigation and RBAC.
   - All stock balances, goods receipts (GRN), material issues, returns, transfers, stock adjustments, paper reels, WIP lots, and finished goods deliveries operate through `inventoryEngine.ts` + WMS Firestore collections.
   - `migrateLegacyWarehouseData()` safely consolidates legacy `warehouseStock` / `warehouseReels` / `mrpMaterials` records into WMS `warehouses`, `warehouseItems`, `inventoryBalances`, and `paperReels` without deleting historical records.

2. **Sales Orders Starting Point & 4-Department Approval Gate**:
   - `CSOrder` is the official starting point.
   - Four sequential/structured department approvals (`cs`, `artwork`, `plate`, `mrp`) track `Pending | Approved | Rejected | ReapprovalRequired`.
   - Rejections require a mandatory reason and append to `approvalHistory`.
   - Editing critical specs triggers selective `approvalSpecHashes` diffing, marking only affected departments as `ReapprovalRequired`.
   - Orders only enter Manufacturing (`PlanningJob`) when the user clicks **Transfer to Manufacturing** (`transferCSOrderToManufacturing`) after 4/4 approvals pass, or when an Admin creates an audited `isExceptionalJob`.

3. **Canonical Job Order Number & Global Search (`Ctrl/Cmd + K`)**:
   - `jobOrderNumber` links `CSOrder`, `PlanningJob`, `MaterialReservation`, `MaterialIssue`, `GoodsReceipt`, `WipInventory`, `ProductionReceipt`, `FinishedGoodsDelivery`, `MaterialPurchaseRequest`, `MRPPurchaseOrder`, `ArtworkVersionRecord`, and `Bag3DConfig`.

4. **Partial Postings & PR/PO Integrity**:
   - `computePartialPostingDelta()` computes exact remaining deltas vs `postedQty` and short-circuits duplicate `processedIdempotencyKeys`.
   - `computeMrpItemAvailability()` subtracts `convertedQty` on open PRs and skips PRs marked `PO Created` or linked via `linkedPoId` / `linkedPrId` so PR and PO pipeline quantities never double-count.

5. **Real Artwork Storage & PACKTEC 3D Bag Studio**:
   - `artworkStorageService.ts` uploads PDF/PNG/JPG/SVG files to Firebase Storage (`/artwork/{jobOrderNumber}/`), sanitizes SVGs with `DOMPurify`, and renders PDF page-1 previews via `pdfjs-dist`.
   - `src/components/studio3d/` provides an interactive Three.js configurator covering all 8 bag types × 5 handle types compatibility matrix, procedural PBR paper substrates, 2D UV artwork mapping, versioned `bag3dConfigs` saves, PNG snapshots, and `jsPDF` approval spec sheet exports.

## 2. Firebase & Storage Deployment

```bash
# Deploy Firestore rules
firebase deploy --only firestore:rules

# Deploy Firebase Storage rules
firebase deploy --only storage
```

If deploying CORS for browser uploads & snapshot captures on Firebase Storage bucket `gen-lang-client-0754912513.firebasestorage.app`:
```json
[
  {
    "origin": ["*"],
    "method": ["GET", "HEAD", "PUT", "POST", "DELETE"],
    "responseHeader": ["Content-Type", "Authorization", "x-goog-resumable"],
    "maxAgeSeconds": 3600
  }
]
```
Apply with `gsutil cors set cors.json gs://gen-lang-client-0754912513.firebasestorage.app`.

## 3. Verification Commands

```bash
npx vitest run
npx eslint firestore.rules
npm run lint
npm run build
```
