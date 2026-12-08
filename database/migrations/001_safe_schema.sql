-- ====================================================================
-- PACKTEC ERP — Migration 001 (Safe Non-Destructive Baseline)
-- Idempotent baseline tables; never drops existing production data.
-- ====================================================================

CREATE TABLE IF NOT EXISTS `schema_migrations` (
  `version` VARCHAR(64) NOT NULL,
  `applied_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`version`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `orders` (
  `id` VARCHAR(128) NOT NULL,
  `job_order_number` VARCHAR(128) NOT NULL UNIQUE,
  `client_name` VARCHAR(200) NOT NULL,
  `brand` VARCHAR(150) NOT NULL,
  `bag_type` VARCHAR(80) NOT NULL DEFAULT 'Bag',
  `order_qty` INT NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `planning_jobs` (
  `id` VARCHAR(128) NOT NULL,
  `job_order_number` VARCHAR(128) NOT NULL,
  `cs_order_id` VARCHAR(128) DEFAULT NULL,
  `customer` VARCHAR(200) NOT NULL,
  `qty_bags` INT NOT NULL DEFAULT 0,
  `produced_qty` INT NOT NULL DEFAULT 0,
  `status` VARCHAR(40) NOT NULL DEFAULT 'Unscheduled',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_pj_job_order_number` (`job_order_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO `schema_migrations` (`version`) VALUES ('001_safe_schema');
