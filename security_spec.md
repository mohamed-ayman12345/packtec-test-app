# Pack-tec ERP Security Specification & Threat Model

## 1. Data Invariants
1. Every document across `csOrders`, `planningJobs`, `warehouseStock`, `warehouseReels`, `finishedGoods`, `warehouseConsumables`, `exportContainers`, `containerPlans`, `teamMembers`, and `customMachines` MUST carry an `ownerUid` strictly equal to `request.auth.uid` on creation and immutable on updates.
2. All document IDs (`{uid}`, `{orderId}`, `{jobId}`, `{itemId}`, `{reelId}`, `{palletId}`, `{consumableId}`, `{containerId}`, `{planId}`, `{memberId}`, `{machineId}`) MUST match `^[a-zA-Z0-9_\-]+$` with length <= 128.
3. All `createdAt` and `updatedAt` timestamps MUST equal `request.time` (serverTimestamp) on creation, and `updatedAt` MUST equal `request.time` on updates while `createdAt` remains immutable.
4. User profiles (`/users/{uid}`) contain PII (`email`) and are readable/writable only by the owning user (`request.auth.uid == uid`) or verified Admins; users cannot self-assign `Admin` role during creation or update.
5. Terminal order/job/container states (`Completed`, `Shipped`, or cancelled `csOrders`) are locked from non-admin modification.
6. Every `allow list` query rule evaluates `resource.data.ownerUid == request.auth.uid || isBootstrapAdmin()` without `get()` or `exists()` lookups.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Write**: `POST /csOrders/ord1` with `auth == null` -> DENIED.
2. **Unverified Email Write**: `POST /planningJobs/job1` with `email_verified == false` -> DENIED.
3. **Identity Spoofing**: `POST /csOrders/ord2` with `ownerUid: "other-user-uid"` != `request.auth.uid` -> DENIED.
4. **ID Poisoning**: `POST /planningJobs/invalid$$id_with_1500_chars...` -> DENIED by `isValidId()`.
5. **Shadow / Ghost Field Injection**: `POST /warehouseStock/stk1` adding `{ isAdmin: true }` -> DENIED by `hasOnly(...)`.
6. **Privilege Escalation**: `PUT /users/{uid}` changing `role: "Admin"` as non-admin -> DENIED.
7. **PII Blanket Read**: `GET /users/otherUid` by non-admin -> DENIED.
8. **Blanket List Scraping**: `LIST /csOrders` without `ownerUid == request.auth.uid` by non-admin -> DENIED.
9. **Timestamp Forgery**: `POST /planningJobs/job2` with client-supplied past `createdAt` != `request.time` -> DENIED.
10. **Immutable Field Mutation**: `PUT /csOrders/ord1` mutating `ownerUid` or `createdAt` -> DENIED.
11. **Terminal State Bypass**: `PUT /planningJobs/job1` changing `qtyBags` after `status == "Completed"` by non-admin -> DENIED.
12. **Array / String Overflow (DoW)**: `POST /planningJobs/job3` with `bagDescription` > 1000 chars or `shiftLogs.size() > 200` -> DENIED.
