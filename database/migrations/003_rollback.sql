-- ====================================================================
-- PACKTEC ERP — Rollback Script for Migration 003
-- Only removes additive columns introduced in 003 if explicit rollback is requested.
-- ====================================================================

ALTER TABLE `planning_jobs`
  DROP COLUMN IF EXISTS `printed_or_plain`,
  DROP COLUMN IF EXISTS `sales_order_id`,
  DROP COLUMN IF EXISTS `cs_order_id`,
  DROP COLUMN IF EXISTS `job_order_number`;

ALTER TABLE `orders`
  DROP COLUMN IF EXISTS `is_cancelled`,
  DROP COLUMN IF EXISTS `is_draft`,
  DROP COLUMN IF EXISTS `transferred_by`,
  DROP COLUMN IF EXISTS `transferred_at`,
  DROP COLUMN IF EXISTS `transferred_to_manufacturing`,
  DROP COLUMN IF EXISTS `requires_mrp_approval`,
  DROP COLUMN IF EXISTS `requires_artwork_approval`,
  DROP COLUMN IF EXISTS `requires_cs_approval`,
  DROP COLUMN IF EXISTS `mrp_rejected_reason`,
  DROP COLUMN IF EXISTS `plate_rejected_reason`,
  DROP COLUMN IF EXISTS `artwork_rejected_reason`,
  DROP COLUMN IF EXISTS `cs_rejected_reason`,
  DROP COLUMN IF EXISTS `plate_arrived`;

DELETE FROM `schema_migrations` WHERE `version` = '003_unify_approvals_routing_and_canonical_keys';
