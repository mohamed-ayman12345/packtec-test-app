-- ====================================================================
-- PACKTEC ERP — Migration 004 Safe Rollback
-- Removes only empty QMS/004 structures when explicitly rolling back.
-- Never destroys core ERP orders/planning/inventory records.
-- ====================================================================

DROP TABLE IF EXISTS `customer_quality_complaints`;
DROP TABLE IF EXISTS `supplier_quality_ratings`;
DROP TABLE IF EXISTS `quality_certificates`;
DROP TABLE IF EXISTS `quality_releases`;
DROP TABLE IF EXISTS `quality_capa_actions`;
DROP TABLE IF EXISTS `quality_capa`;
DROP TABLE IF EXISTS `quality_rework_orders`;
DROP TABLE IF EXISTS `quality_dispositions`;
DROP TABLE IF EXISTS `quality_holds`;
DROP TABLE IF EXISTS `quality_nonconformances`;
DROP TABLE IF EXISTS `inspection_results`;
DROP TABLE IF EXISTS `inspection_samples`;
DROP TABLE IF EXISTS `quality_inspections`;
DROP TABLE IF EXISTS `defect_categories`;
DROP TABLE IF EXISTS `inspection_plan_items`;
DROP TABLE IF EXISTS `inspection_plans`;
DROP TABLE IF EXISTS `quality_standards`;

DELETE FROM `schema_migrations` WHERE `version` = '004_unified_erp_and_complete_qms';
