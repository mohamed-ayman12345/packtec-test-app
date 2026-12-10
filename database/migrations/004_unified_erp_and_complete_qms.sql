-- ====================================================================
-- PACKTEC ERP — Migration 004: Unified ERP Repair & Complete QMS (17 Tables)
-- Safe idempotent additive DDL for upgrading existing installations without data loss.
-- Zero seed/demo records inserted.
-- ====================================================================

DELIMITER //

CREATE PROCEDURE `packtec_m004_add_col`(
  IN tbl VARCHAR(64),
  IN col VARCHAR(64),
  IN ddl_def VARCHAR(500)
)
BEGIN
  IF EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = tbl
  ) AND NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = tbl AND COLUMN_NAME = col
  ) THEN
    SET @sql_stmt = CONCAT('ALTER TABLE `', tbl, '` ADD COLUMN `', col, '` ', ddl_def);
    PREPARE stmt FROM @sql_stmt;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;
END //

CREATE PROCEDURE `packtec_m004_add_idx`(
  IN tbl VARCHAR(64),
  IN idx_name VARCHAR(64),
  IN col_expr VARCHAR(200)
)
BEGIN
  IF EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = tbl
  ) AND NOT EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = tbl AND INDEX_NAME = idx_name
  ) THEN
    SET @sql_stmt = CONCAT('CREATE INDEX `', idx_name, '` ON `', tbl, '` (', col_expr, ')');
    PREPARE stmt FROM @sql_stmt;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;
END //

DELIMITER ;

-- 1. Unify canonical Job Order & QMS columns on existing tables
CALL `packtec_m004_add_col`('orders', 'job_order_number', 'VARCHAR(128) DEFAULT NULL AFTER `id`');
CALL `packtec_m004_add_col`('orders', 'job_order_no', 'VARCHAR(128) DEFAULT NULL AFTER `job_order_number`');
CALL `packtec_m004_add_col`('orders', 'customer_id', 'VARCHAR(128) DEFAULT NULL AFTER `date`');
CALL `packtec_m004_add_col`('orders', 'deleted_at', 'TIMESTAMP NULL DEFAULT NULL');

CALL `packtec_m004_add_col`('users', 'firebase_uid', 'VARCHAR(128) DEFAULT NULL AFTER `id`');
CALL `packtec_m004_add_col`('users', 'planning_role', "VARCHAR(64) NOT NULL DEFAULT 'Viewer'");
CALL `packtec_m004_add_col`('users', 'cs_role', "VARCHAR(64) NOT NULL DEFAULT 'None (Planning Only)'");
CALL `packtec_m004_add_col`('users', 'warehouse_role', "VARCHAR(64) NOT NULL DEFAULT 'None'");
CALL `packtec_m004_add_col`('users', 'warehouse_permissions_json', 'JSON DEFAULT NULL');
CALL `packtec_m004_add_col`('users', 'quality_role', "VARCHAR(64) NOT NULL DEFAULT 'None'");
CALL `packtec_m004_add_col`('users', 'quality_permissions_json', 'JSON DEFAULT NULL');
CALL `packtec_m004_add_col`('users', 'deleted_at', 'TIMESTAMP NULL DEFAULT NULL');

CALL `packtec_m004_add_col`('planning_jobs', 'job_order_number', 'VARCHAR(128) DEFAULT NULL AFTER `order_id`');
CALL `packtec_m004_add_col`('planning_jobs', 'deleted_at', 'TIMESTAMP NULL DEFAULT NULL');

CALL `packtec_m004_add_col`('production_shift_logs', 'job_order_number', 'VARCHAR(128) DEFAULT NULL AFTER `job_id`');
CALL `packtec_m004_add_col`('production_shift_logs', 'stage', "ENUM('Printing','Slitting','Converting') NOT NULL DEFAULT 'Converting' AFTER `job_order_number`");

-- Backfill canonical job_order_number <-> job_order_no safely
UPDATE `orders`
SET
  `job_order_number` = COALESCE(NULLIF(`job_order_number`, ''), NULLIF(`job_order_no`, ''), `id`),
  `job_order_no`     = COALESCE(NULLIF(`job_order_no`, ''), NULLIF(`job_order_number`, ''), `id`);

UPDATE `planning_jobs` pj
LEFT JOIN `orders` o ON pj.`order_id` = o.`id`
SET pj.`job_order_number` = COALESCE(NULLIF(pj.`job_order_number`, ''), o.`job_order_number`, o.`job_order_no`, pj.`id`);

CALL `packtec_m004_add_idx`('orders', 'idx_orders_m004_jon', '`job_order_number`');
CALL `packtec_m004_add_idx`('planning_jobs', 'idx_pj_m004_jon', '`job_order_number`');
CALL `packtec_m004_add_idx`('production_shift_logs', 'idx_psl_m004_jon', '`job_order_number`');

-- 2. Ensure Job Order sequence & core audit/QMS tables exist (delegating DDL cleanly via IF NOT EXISTS)
CREATE TABLE IF NOT EXISTS `job_order_sequences` (
  `seq_year` CHAR(2) NOT NULL,
  `last_seq` INT UNSIGNED NOT NULL DEFAULT 1000,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`seq_year`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `audit_logs` (
  `id` VARCHAR(128) NOT NULL,
  `user_id` VARCHAR(128) DEFAULT NULL,
  `username` VARCHAR(150) NOT NULL,
  `user_role` VARCHAR(100) DEFAULT NULL,
  `module` VARCHAR(64) NOT NULL,
  `action` VARCHAR(120) NOT NULL,
  `entity` VARCHAR(80) NOT NULL,
  `entity_id` VARCHAR(128) NOT NULL,
  `job_order_number` VARCHAR(128) DEFAULT NULL,
  `previous_values` JSON DEFAULT NULL,
  `new_values` JSON DEFAULT NULL,
  `reason` VARCHAR(500) DEFAULT NULL,
  `ip_address` VARCHAR(64) DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_audit_entity` (`entity`, `entity_id`),
  INDEX `idx_audit_job` (`job_order_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. All 17 QMS tables (additive IF NOT EXISTS)
CREATE TABLE IF NOT EXISTS `quality_standards` (
  `id` VARCHAR(128) NOT NULL,
  `standard_code` VARCHAR(64) NOT NULL UNIQUE,
  `name` VARCHAR(200) NOT NULL,
  `stage` ENUM('IQC', 'PRE_PRODUCTION', 'PRINTING', 'SLITTING', 'CONVERTING', 'IN_PROCESS', 'FQC') NOT NULL,
  `customer_id` VARCHAR(128) DEFAULT NULL,
  `product_id` VARCHAR(128) DEFAULT NULL,
  `bag_type` VARCHAR(60) DEFAULT NULL,
  `aql_code` VARCHAR(20) DEFAULT '1.5',
  `inspection_level` ENUM('I', 'II', 'III', 'S1', 'S2', 'S3', 'S4') NOT NULL DEFAULT 'II',
  `parameters_json` JSON NOT NULL,
  `version` INT NOT NULL DEFAULT 1,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_by` VARCHAR(120) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `inspection_plans` (
  `id` VARCHAR(128) NOT NULL,
  `plan_code` VARCHAR(64) NOT NULL UNIQUE,
  `name` VARCHAR(200) NOT NULL,
  `stage` ENUM('IQC', 'PRE_PRODUCTION', 'PRINTING', 'SLITTING', 'CONVERTING', 'IN_PROCESS', 'FQC') NOT NULL,
  `standard_id` VARCHAR(128) DEFAULT NULL,
  `material_category` VARCHAR(80) DEFAULT NULL,
  `supplier_id` VARCHAR(128) DEFAULT NULL,
  `customer_id` VARCHAR(128) DEFAULT NULL,
  `aql_critical` DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  `aql_major` DECIMAL(5,2) NOT NULL DEFAULT 1.50,
  `aql_minor` DECIMAL(5,2) NOT NULL DEFAULT 2.50,
  `inspection_level` ENUM('I', 'II', 'III') NOT NULL DEFAULT 'II',
  `frequency_label` VARCHAR(100) DEFAULT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_by` VARCHAR(120) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `inspection_plan_items` (
  `id` VARCHAR(128) NOT NULL,
  `inspection_plan_id` VARCHAR(128) NOT NULL,
  `sequence_no` INT NOT NULL DEFAULT 1,
  `parameter_code` VARCHAR(64) NOT NULL,
  `parameter_name` VARCHAR(180) NOT NULL,
  `check_type` ENUM('Numeric', 'Boolean', 'Visual', 'Color', 'Functional') NOT NULL DEFAULT 'Numeric',
  `target_value` VARCHAR(80) DEFAULT NULL,
  `min_value` DECIMAL(14,4) DEFAULT NULL,
  `max_value` DECIMAL(14,4) DEFAULT NULL,
  `unit` VARCHAR(30) DEFAULT NULL,
  `is_critical` TINYINT(1) NOT NULL DEFAULT 0,
  `test_method` VARCHAR(180) DEFAULT NULL,
  PRIMARY KEY (`id`),
  INDEX `idx_ipi_plan` (`inspection_plan_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `defect_categories` (
  `id` VARCHAR(128) NOT NULL,
  `defect_code` VARCHAR(64) NOT NULL UNIQUE,
  `name` VARCHAR(180) NOT NULL,
  `name_ar` VARCHAR(180) DEFAULT NULL,
  `category` VARCHAR(100) NOT NULL,
  `default_severity` ENUM('Minor', 'Major', 'Critical') NOT NULL DEFAULT 'Major',
  `applicable_stage` VARCHAR(60) NOT NULL DEFAULT 'ALL',
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `quality_inspections` (
  `id` VARCHAR(128) NOT NULL,
  `inspection_number` VARCHAR(80) NOT NULL UNIQUE,
  `stage` ENUM('IQC', 'PRE_PRODUCTION', 'PRINTING', 'SLITTING', 'CONVERTING', 'IN_PROCESS', 'FQC') NOT NULL,
  `inspection_mode` ENUM('Incoming', 'FirstPiece', 'Periodic', 'Random', 'Batch', 'Shift', 'FinalAQL', 'PreProdGate') NOT NULL DEFAULT 'Batch',
  `inspection_plan_id` VARCHAR(128) DEFAULT NULL,
  `job_order_number` VARCHAR(128) DEFAULT NULL,
  `production_operation_id` VARCHAR(128) DEFAULT NULL,
  `goods_receipt_id` VARCHAR(128) DEFAULT NULL,
  `purchase_order_id` VARCHAR(128) DEFAULT NULL,
  `supplier_id` VARCHAR(128) DEFAULT NULL,
  `supplier_name` VARCHAR(180) DEFAULT NULL,
  `item_id` VARCHAR(128) DEFAULT NULL,
  `material_lot_id` VARCHAR(128) DEFAULT NULL,
  `finished_goods_lot_id` VARCHAR(128) DEFAULT NULL,
  `machine_name` VARCHAR(64) DEFAULT NULL,
  `shift` VARCHAR(20) DEFAULT NULL,
  `operator_name` VARCHAR(120) DEFAULT NULL,
  `batch_number` VARCHAR(80) DEFAULT NULL,
  `qty_lot` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `qty_sampled` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `qty_accepted` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `qty_rejected` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `qty_held` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `aql_critical_limit` INT NOT NULL DEFAULT 0,
  `aql_major_limit` INT NOT NULL DEFAULT 0,
  `aql_minor_limit` INT NOT NULL DEFAULT 0,
  `critical_defects` INT NOT NULL DEFAULT 0,
  `major_defects` INT NOT NULL DEFAULT 0,
  `minor_defects` INT NOT NULL DEFAULT 0,
  `outcome` ENUM('Pending', 'Accepted', 'Partially Accepted', 'Rejected', 'On Hold') NOT NULL DEFAULT 'Pending',
  `status` ENUM('Draft', 'Scheduled', 'In Progress', 'Pending Review', 'Approved', 'Rejected', 'On Hold', 'Closed') NOT NULL DEFAULT 'Draft',
  `inspector_id` VARCHAR(128) DEFAULT NULL,
  `inspector_name` VARCHAR(120) NOT NULL,
  `reviewed_by` VARCHAR(120) DEFAULT NULL,
  `coa_reference` VARCHAR(200) DEFAULT NULL,
  `notes` TEXT DEFAULT NULL,
  `inspected_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `closed_at` TIMESTAMP NULL DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_qi_job` (`job_order_number`),
  INDEX `idx_qi_status` (`status`),
  INDEX `idx_qi_lot` (`material_lot_id`),
  INDEX `idx_qi_op` (`production_operation_id`),
  INDEX `idx_qi_fglot` (`finished_goods_lot_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `inspection_samples` (
  `id` VARCHAR(128) NOT NULL,
  `inspection_id` VARCHAR(128) NOT NULL,
  `sample_no` INT NOT NULL,
  `sample_code` VARCHAR(80) DEFAULT NULL,
  `sample_size` DECIMAL(12,3) NOT NULL DEFAULT 1.000,
  `result_status` ENUM('Pass', 'Fail', 'Conditional') NOT NULL DEFAULT 'Pass',
  `notes` VARCHAR(300) DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_isamp_insp` (`inspection_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `inspection_results` (
  `id` VARCHAR(128) NOT NULL,
  `inspection_id` VARCHAR(128) NOT NULL,
  `sample_id` VARCHAR(128) DEFAULT NULL,
  `plan_item_id` VARCHAR(128) DEFAULT NULL,
  `parameter_name` VARCHAR(180) NOT NULL,
  `measured_value` VARCHAR(120) NOT NULL,
  `numeric_value` DECIMAL(14,4) DEFAULT NULL,
  `spec_min` DECIMAL(14,4) DEFAULT NULL,
  `spec_max` DECIMAL(14,4) DEFAULT NULL,
  `passed` TINYINT(1) NOT NULL DEFAULT 1,
  `defect_code` VARCHAR(64) DEFAULT NULL,
  `severity` ENUM('Minor', 'Major', 'Critical') DEFAULT NULL,
  `defect_qty` DECIMAL(12,3) NOT NULL DEFAULT 0.000,
  `recorded_by` VARCHAR(120) NOT NULL,
  `recorded_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_ires_insp` (`inspection_id`),
  INDEX `idx_ires_defect` (`defect_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `quality_nonconformances` (
  `id` VARCHAR(128) NOT NULL,
  `ncr_number` VARCHAR(80) NOT NULL UNIQUE,
  `inspection_id` VARCHAR(128) DEFAULT NULL,
  `job_order_number` VARCHAR(128) DEFAULT NULL,
  `supplier_id` VARCHAR(128) DEFAULT NULL,
  `item_id` VARCHAR(128) DEFAULT NULL,
  `material_lot_id` VARCHAR(128) DEFAULT NULL,
  `finished_goods_lot_id` VARCHAR(128) DEFAULT NULL,
  `production_operation_id` VARCHAR(128) DEFAULT NULL,
  `machine_name` VARCHAR(64) DEFAULT NULL,
  `customer_complaint_id` VARCHAR(128) DEFAULT NULL,
  `defect_code` VARCHAR(64) DEFAULT NULL,
  `severity` ENUM('Minor', 'Major', 'Critical') NOT NULL DEFAULT 'Major',
  `affected_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `unit` VARCHAR(20) NOT NULL DEFAULT 'PCS',
  `description` TEXT NOT NULL,
  `root_cause` TEXT DEFAULT NULL,
  `responsible_department` VARCHAR(100) DEFAULT NULL,
  `status` ENUM('Open', 'Under Investigation', 'Action Required', 'Pending Verification', 'Closed') NOT NULL DEFAULT 'Open',
  `raised_by` VARCHAR(120) NOT NULL,
  `verified_by` VARCHAR(120) DEFAULT NULL,
  `closed_at` TIMESTAMP NULL DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_ncr_job` (`job_order_number`),
  INDEX `idx_ncr_status` (`status`),
  INDEX `idx_ncr_defect` (`defect_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `quality_holds` (
  `id` VARCHAR(128) NOT NULL,
  `hold_number` VARCHAR(80) NOT NULL UNIQUE,
  `hold_scope` ENUM('RawMaterial', 'PaperReel', 'WIP', 'FinishedGoods', 'Shipping') NOT NULL,
  `job_order_number` VARCHAR(128) DEFAULT NULL,
  `item_id` VARCHAR(128) NOT NULL,
  `warehouse_id` VARCHAR(128) NOT NULL,
  `material_lot_id` VARCHAR(128) DEFAULT NULL,
  `finished_goods_lot_id` VARCHAR(128) DEFAULT NULL,
  `reel_id` VARCHAR(128) DEFAULT NULL,
  `inspection_id` VARCHAR(128) DEFAULT NULL,
  `ncr_id` VARCHAR(128) DEFAULT NULL,
  `held_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `released_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `scrapped_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `unit` VARCHAR(20) NOT NULL DEFAULT 'PCS',
  `reason` VARCHAR(500) NOT NULL,
  `status` ENUM('Active', 'Partially Released', 'Released', 'Scrapped') NOT NULL DEFAULT 'Active',
  `inventory_tx_id` VARCHAR(128) DEFAULT NULL,
  `placed_by` VARCHAR(120) NOT NULL,
  `released_by` VARCHAR(120) DEFAULT NULL,
  `placed_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `released_at` TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  INDEX `idx_qhold_job` (`job_order_number`),
  INDEX `idx_qhold_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `quality_dispositions` (
  `id` VARCHAR(128) NOT NULL,
  `ncr_id` VARCHAR(128) NOT NULL,
  `hold_id` VARCHAR(128) DEFAULT NULL,
  `disposition_type` ENUM('UseAsIs', 'Rework', 'Scrap', 'ReturnToSupplier', 'SortAndSeparate') NOT NULL,
  `qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `justification` VARCHAR(500) NOT NULL,
  `decided_by` VARCHAR(120) NOT NULL,
  `approved_by` VARCHAR(120) DEFAULT NULL,
  `inventory_tx_id` VARCHAR(128) DEFAULT NULL,
  `decided_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `quality_rework_orders` (
  `id` VARCHAR(128) NOT NULL,
  `rework_number` VARCHAR(80) NOT NULL UNIQUE,
  `job_order_number` VARCHAR(128) NOT NULL,
  `ncr_id` VARCHAR(128) DEFAULT NULL,
  `hold_id` VARCHAR(128) DEFAULT NULL,
  `operation_name` VARCHAR(120) NOT NULL,
  `rework_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `accepted_after_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `rejected_after_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `responsible_department` VARCHAR(100) NOT NULL,
  `reason` VARCHAR(500) NOT NULL,
  `status` ENUM('Open', 'In Progress', 'Pending Re-Inspection', 'Accepted', 'Rejected', 'Closed') NOT NULL DEFAULT 'Open',
  `re_inspection_id` VARCHAR(128) DEFAULT NULL,
  `created_by` VARCHAR(120) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_qrwk_job` (`job_order_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `quality_capa` (
  `id` VARCHAR(128) NOT NULL,
  `capa_number` VARCHAR(80) NOT NULL UNIQUE,
  `ncr_id` VARCHAR(128) DEFAULT NULL,
  `job_order_number` VARCHAR(128) DEFAULT NULL,
  `problem_description` TEXT NOT NULL,
  `containment_action` TEXT DEFAULT NULL,
  `root_cause` TEXT DEFAULT NULL,
  `five_whys_json` JSON DEFAULT NULL,
  `fishbone_json` JSON DEFAULT NULL,
  `corrective_action` TEXT DEFAULT NULL,
  `preventive_action` TEXT DEFAULT NULL,
  `owner_name` VARCHAR(120) NOT NULL,
  `due_date` DATE NOT NULL,
  `effectiveness_verified` TINYINT(1) NOT NULL DEFAULT 0,
  `effectiveness_notes` TEXT DEFAULT NULL,
  `status` ENUM('Open', 'In Progress', 'Pending Verification', 'Overdue', 'Closed') NOT NULL DEFAULT 'Open',
  `approved_by` VARCHAR(120) DEFAULT NULL,
  `closed_at` TIMESTAMP NULL DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_capa_due` (`due_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `quality_capa_actions` (
  `id` VARCHAR(128) NOT NULL,
  `capa_id` VARCHAR(128) NOT NULL,
  `action_type` ENUM('Containment', 'Corrective', 'Preventive', 'Verification') NOT NULL,
  `description` VARCHAR(500) NOT NULL,
  `assigned_to` VARCHAR(120) NOT NULL,
  `due_date` DATE NOT NULL,
  `completed` TINYINT(1) NOT NULL DEFAULT 0,
  `evidence_url` VARCHAR(1500) DEFAULT NULL,
  `completed_at` TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  INDEX `idx_capaa_due` (`due_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `quality_releases` (
  `id` VARCHAR(128) NOT NULL,
  `release_number` VARCHAR(80) NOT NULL UNIQUE,
  `job_order_number` VARCHAR(128) NOT NULL,
  `finished_goods_lot_id` VARCHAR(128) DEFAULT NULL,
  `fqc_inspection_id` VARCHAR(128) DEFAULT NULL,
  `released_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `unit` VARCHAR(20) NOT NULL DEFAULT 'PCS',
  `status` ENUM('Pending', 'Approved', 'Rejected', 'Revoked') NOT NULL DEFAULT 'Pending',
  `approved_by` VARCHAR(120) DEFAULT NULL,
  `approved_at` TIMESTAMP NULL DEFAULT NULL,
  `revoked_by` VARCHAR(120) DEFAULT NULL,
  `revoke_reason` VARCHAR(500) DEFAULT NULL,
  `notes` VARCHAR(500) DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_qrel_job` (`job_order_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `quality_certificates` (
  `id` VARCHAR(128) NOT NULL,
  `certificate_number` VARCHAR(80) NOT NULL UNIQUE,
  `quality_release_id` VARCHAR(128) NOT NULL,
  `job_order_number` VARCHAR(128) NOT NULL,
  `customer_name` VARCHAR(200) NOT NULL,
  `test_summary_json` JSON NOT NULL,
  `issued_by` VARCHAR(120) NOT NULL,
  `issued_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_qcert_job` (`job_order_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `supplier_quality_ratings` (
  `id` VARCHAR(128) NOT NULL,
  `supplier_id` VARCHAR(128) DEFAULT NULL,
  `supplier_name` VARCHAR(180) NOT NULL,
  `period_label` VARCHAR(40) NOT NULL,
  `total_lots_inspected` INT NOT NULL DEFAULT 0,
  `accepted_lots` INT NOT NULL DEFAULT 0,
  `rejected_lots` INT NOT NULL DEFAULT 0,
  `ncr_count` INT NOT NULL DEFAULT 0,
  `defect_rate_pct` DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  `quality_score` DECIMAL(6,2) NOT NULL DEFAULT 100.00,
  `rating_tier` ENUM('Preferred', 'Approved', 'Conditional', 'Probation') NOT NULL DEFAULT 'Approved',
  `calculated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `customer_quality_complaints` (
  `id` VARCHAR(128) NOT NULL,
  `complaint_number` VARCHAR(80) NOT NULL UNIQUE,
  `cs_complaint_id` VARCHAR(128) DEFAULT NULL,
  `job_order_number` VARCHAR(128) DEFAULT NULL,
  `customer_name` VARCHAR(200) NOT NULL,
  `defect_code` VARCHAR(64) DEFAULT NULL,
  `severity` ENUM('Minor', 'Major', 'Critical') NOT NULL DEFAULT 'Major',
  `affected_qty` DECIMAL(14,3) DEFAULT 0.000,
  `description` TEXT NOT NULL,
  `investigation_notes` TEXT DEFAULT NULL,
  `root_cause` TEXT DEFAULT NULL,
  `corrective_action` TEXT DEFAULT NULL,
  `customer_response` TEXT DEFAULT NULL,
  `linked_ncr_id` VARCHAR(128) DEFAULT NULL,
  `linked_capa_id` VARCHAR(128) DEFAULT NULL,
  `status` ENUM('Registered', 'Under Investigation', 'CAPA Initiated', 'Responded', 'Closed') NOT NULL DEFAULT 'Registered',
  `registered_by` VARCHAR(120) NOT NULL,
  `closed_at` TIMESTAMP NULL DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_cqc_job` (`job_order_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP PROCEDURE IF EXISTS `packtec_m004_add_col`;
DROP PROCEDURE IF EXISTS `packtec_m004_add_idx`;

INSERT IGNORE INTO `schema_migrations` (`version`, `batch`)
VALUES ('004_unified_erp_and_complete_qms', 4);
