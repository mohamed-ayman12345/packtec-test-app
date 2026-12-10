-- ====================================================================
-- PACKTEC ERP — Migration 003 (Approvals Gate, Routing & Canonical Keys)
-- Safe idempotent additive DDL (no DROP / TRUNCATE, no seed data).
-- NOTE: Prepared for MySQL 5.7+ / 8.0+ / MariaDB 10.3+. Do NOT auto-run without authorization.
-- ====================================================================

DELIMITER //

CREATE PROCEDURE `packtec_add_col_if_missing`(
  IN tbl VARCHAR(64),
  IN col VARCHAR(64),
  IN ddl_def VARCHAR(500)
)
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = tbl AND COLUMN_NAME = col
  ) THEN
    SET @sql_stmt = CONCAT('ALTER TABLE `', tbl, '` ADD COLUMN `', col, '` ', ddl_def);
    PREPARE stmt FROM @sql_stmt;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;
END //

DELIMITER ;

CALL `packtec_add_col_if_missing`('orders', 'plate_arrived', 'TINYINT(1) NOT NULL DEFAULT 0 AFTER `artwork`');
CALL `packtec_add_col_if_missing`('orders', 'cs_rejected_reason', 'VARCHAR(500) DEFAULT NULL AFTER `revised_by`');
CALL `packtec_add_col_if_missing`('orders', 'artwork_rejected_reason', 'VARCHAR(500) DEFAULT NULL AFTER `artwork`');
CALL `packtec_add_col_if_missing`('orders', 'plate_rejected_reason', 'VARCHAR(500) DEFAULT NULL AFTER `plate_arrived`');
CALL `packtec_add_col_if_missing`('orders', 'mrp_rejected_reason', 'VARCHAR(500) DEFAULT NULL AFTER `mrp`');
CALL `packtec_add_col_if_missing`('orders', 'requires_cs_approval', 'TINYINT(1) NOT NULL DEFAULT 1 AFTER `mrp_rejected_reason`');
CALL `packtec_add_col_if_missing`('orders', 'requires_artwork_approval', 'TINYINT(1) NOT NULL DEFAULT 1 AFTER `requires_cs_approval`');
CALL `packtec_add_col_if_missing`('orders', 'requires_mrp_approval', 'TINYINT(1) NOT NULL DEFAULT 1 AFTER `requires_artwork_approval`');
CALL `packtec_add_col_if_missing`('orders', 'transferred_to_manufacturing', 'TINYINT(1) NOT NULL DEFAULT 0 AFTER `requires_mrp_approval`');
CALL `packtec_add_col_if_missing`('orders', 'transferred_at', 'TIMESTAMP NULL DEFAULT NULL AFTER `transferred_to_manufacturing`');
CALL `packtec_add_col_if_missing`('orders', 'transferred_by', 'VARCHAR(120) DEFAULT NULL AFTER `transferred_at`');
CALL `packtec_add_col_if_missing`('orders', 'is_draft', 'TINYINT(1) NOT NULL DEFAULT 0 AFTER `transferred_by`');
CALL `packtec_add_col_if_missing`('orders', 'is_cancelled', 'TINYINT(1) NOT NULL DEFAULT 0 AFTER `is_draft`');

CALL `packtec_add_col_if_missing`('planning_jobs', 'job_order_number', 'VARCHAR(128) DEFAULT NULL AFTER `order_id`');
CALL `packtec_add_col_if_missing`('planning_jobs', 'cs_order_id', 'VARCHAR(128) DEFAULT NULL AFTER `job_order_number`');
CALL `packtec_add_col_if_missing`('planning_jobs', 'sales_order_id', 'VARCHAR(128) DEFAULT NULL AFTER `cs_order_id`');
CALL `packtec_add_col_if_missing`('planning_jobs', 'printed_or_plain', "ENUM('Printed', 'Plain') NOT NULL DEFAULT 'Printed' AFTER `sales_order_id`");

DROP PROCEDURE IF EXISTS `packtec_add_col_if_missing`;

-- Backfill canonical job_order_number & cs_order_id safely without overwriting existing values
UPDATE `planning_jobs` pj
INNER JOIN `orders` o ON pj.`order_id` = o.`id`
SET
  pj.`job_order_number` = COALESCE(NULLIF(pj.`job_order_number`, ''), o.`job_order_no`, o.`id`),
  pj.`cs_order_id` = COALESCE(NULLIF(pj.`cs_order_id`, ''), o.`id`),
  pj.`sales_order_id` = COALESCE(NULLIF(pj.`sales_order_id`, ''), o.`id`),
  pj.`printed_or_plain` = o.`printed_or_plain`;

INSERT IGNORE INTO `schema_migrations` (`version`) VALUES ('003_unify_approvals_routing_and_canonical_keys');
