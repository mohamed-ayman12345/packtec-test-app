-- ====================================================================
-- PACKTEC ERP — Migration 002 (Canonical Job Order, Approvals, 3D Studio & WMS)
-- Safe additive tables & columns (no DROP / TRUNCATE).
-- ====================================================================

CREATE TABLE IF NOT EXISTS `order_department_approvals` (
  `id` VARCHAR(128) NOT NULL,
  `cs_order_id` VARCHAR(128) NOT NULL,
  `job_order_number` VARCHAR(128) NOT NULL,
  `department` ENUM('cs', 'artwork', 'plate', 'mrp') NOT NULL,
  `status` ENUM('Pending', 'Approved', 'Rejected', 'ReapprovalRequired') NOT NULL DEFAULT 'Pending',
  `actor_name` VARCHAR(120) DEFAULT NULL,
  `reason` VARCHAR(500) DEFAULT NULL,
  `spec_hash` VARCHAR(128) DEFAULT NULL,
  `decided_at` TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_order_dept` (`cs_order_id`, `department`),
  INDEX `idx_oda_job` (`job_order_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `artwork_versions` (
  `id` VARCHAR(128) NOT NULL,
  `cs_order_id` VARCHAR(128) NOT NULL,
  `job_order_number` VARCHAR(128) NOT NULL,
  `version_number` INT NOT NULL,
  `files_json` JSON NOT NULL,
  `notes` VARCHAR(500) DEFAULT NULL,
  `created_by` VARCHAR(120) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_art_job` (`job_order_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `bag_3d_configs` (
  `id` VARCHAR(128) NOT NULL,
  `cs_order_id` VARCHAR(128) DEFAULT NULL,
  `job_order_number` VARCHAR(128) NOT NULL,
  `version_number` INT NOT NULL,
  `bag_type` VARCHAR(40) NOT NULL,
  `handle_type` VARCHAR(40) NOT NULL,
  `width_cm` DECIMAL(8,2) NOT NULL,
  `gusset_cm` DECIMAL(8,2) NOT NULL,
  `length_cm` DECIMAL(8,2) NOT NULL,
  `gsm` INT NOT NULL,
  `paper_substrate` VARCHAR(40) NOT NULL,
  `panel_placements_json` JSON NOT NULL,
  `snapshot_url` VARCHAR(2000) DEFAULT NULL,
  `approved` TINYINT(1) NOT NULL DEFAULT 0,
  `approved_by` VARCHAR(120) DEFAULT NULL,
  `approved_at` TIMESTAMP NULL DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_b3d_job` (`job_order_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `wms_inventory_transactions` (
  `id` VARCHAR(128) NOT NULL,
  `tx_number` VARCHAR(80) NOT NULL UNIQUE,
  `tx_type` VARCHAR(40) NOT NULL,
  `item_id` VARCHAR(128) NOT NULL,
  `warehouse_id` VARCHAR(128) NOT NULL,
  `job_order_number` VARCHAR(128) DEFAULT NULL,
  `qty_in` DECIMAL(12,3) NOT NULL DEFAULT 0.000,
  `qty_out` DECIMAL(12,3) NOT NULL DEFAULT 0.000,
  `balance_after` DECIMAL(12,3) NOT NULL DEFAULT 0.000,
  `idempotency_key` VARCHAR(128) DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_wms_tx_job` (`job_order_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO `schema_migrations` (`version`) VALUES ('002_job_order_and_wms_links');
