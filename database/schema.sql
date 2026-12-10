-- ====================================================================
-- PACKTEC ERP & OPERATIONS — UNIFIED PRODUCTION DATABASE SCHEMA
-- MySQL 8.0+ / MariaDB 10.6+ | Engine: InnoDB | Charset: utf8mb4
-- STRICT MODE: ZERO SEED DATA / ZERO FAKE RECORDS
-- ====================================================================

CREATE DATABASE IF NOT EXISTS `packtec_erp`
  DEFAULT CHARACTER SET utf8mb4
  DEFAULT COLLATE utf8mb4_unicode_ci;

USE `packtec_erp`;

SET NAMES utf8mb4;
SET TIME_ZONE = '+00:00';
SET FOREIGN_KEY_CHECKS = 0;

-- ====================================================================
-- 0. SCHEMA MIGRATIONS TRACKING
-- ====================================================================
CREATE TABLE IF NOT EXISTS `schema_migrations` (
  `version` VARCHAR(80) NOT NULL,
  `checksum` CHAR(64) DEFAULT NULL,
  `batch` INT NOT NULL DEFAULT 1,
  `applied_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`version`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ====================================================================
-- 1. CORE: AUTHENTICATION, RBAC, DEPARTMENTS, AUDIT, ATTACHMENTS, NOTIFICATIONS
-- ====================================================================
CREATE TABLE IF NOT EXISTS `departments` (
  `id` VARCHAR(64) NOT NULL,
  `code` VARCHAR(32) NOT NULL UNIQUE,
  `name` VARCHAR(120) NOT NULL,
  `name_ar` VARCHAR(120) DEFAULT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `roles` (
  `id` VARCHAR(64) NOT NULL,
  `code` VARCHAR(64) NOT NULL UNIQUE,
  `name` VARCHAR(120) NOT NULL,
  `module_scope` ENUM('core', 'planning', 'cs', 'warehouse', 'quality') NOT NULL DEFAULT 'core',
  `description` VARCHAR(300) DEFAULT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `permissions` (
  `id` VARCHAR(64) NOT NULL,
  `perm_key` VARCHAR(100) NOT NULL UNIQUE,
  `module` VARCHAR(64) NOT NULL,
  `label` VARCHAR(180) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_perm_module` (`module`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `role_permissions` (
  `role_id` VARCHAR(64) NOT NULL,
  `permission_id` VARCHAR(64) NOT NULL,
  `granted_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`role_id`, `permission_id`),
  CONSTRAINT `fk_rp_role` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_rp_perm` FOREIGN KEY (`permission_id`) REFERENCES `permissions` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `users` (
  `id` VARCHAR(128) NOT NULL,
  `firebase_uid` VARCHAR(128) DEFAULT NULL UNIQUE,
  `username` VARCHAR(100) NOT NULL,
  `name` VARCHAR(150) NOT NULL,
  `email` VARCHAR(180) NOT NULL UNIQUE,
  `password_hash` VARCHAR(255) DEFAULT NULL,
  `initials` VARCHAR(10) NOT NULL DEFAULT 'PT',
  `role` VARCHAR(64) NOT NULL DEFAULT 'Viewer',
  `planning_role` VARCHAR(64) NOT NULL DEFAULT 'Viewer',
  `cs_role` VARCHAR(64) NOT NULL DEFAULT 'None (Planning Only)',
  `warehouse_role` VARCHAR(64) NOT NULL DEFAULT 'None',
  `warehouse_permissions_json` JSON DEFAULT NULL,
  `quality_role` VARCHAR(64) NOT NULL DEFAULT 'None',
  `quality_permissions_json` JSON DEFAULT NULL,
  `department_id` VARCHAR(64) DEFAULT NULL,
  `department` VARCHAR(120) NOT NULL DEFAULT 'Operations',
  `status` ENUM('Active', 'Inactive') NOT NULL DEFAULT 'Active',
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `deleted_at` TIMESTAMP NULL DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_users_email` (`email`),
  INDEX `idx_users_status` (`status`),
  CONSTRAINT `fk_users_dept` FOREIGN KEY (`department_id`) REFERENCES `departments` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `user_roles` (
  `user_id` VARCHAR(128) NOT NULL,
  `role_id` VARCHAR(64) NOT NULL,
  `assigned_by` VARCHAR(128) DEFAULT NULL,
  `assigned_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`user_id`, `role_id`),
  CONSTRAINT `fk_ur_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_ur_role` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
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
  INDEX `idx_audit_job` (`job_order_number`),
  INDEX `idx_audit_user` (`user_id`),
  INDEX `idx_audit_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `attachments` (
  `id` VARCHAR(128) NOT NULL,
  `entity` VARCHAR(80) NOT NULL,
  `entity_id` VARCHAR(128) NOT NULL,
  `job_order_number` VARCHAR(128) DEFAULT NULL,
  `file_name` VARCHAR(255) NOT NULL,
  `mime_type` VARCHAR(120) DEFAULT NULL,
  `file_size_bytes` BIGINT UNSIGNED DEFAULT 0,
  `storage_path` VARCHAR(1000) NOT NULL,
  `download_url` VARCHAR(2000) NOT NULL,
  `uploaded_by` VARCHAR(150) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_att_entity` (`entity`, `entity_id`),
  INDEX `idx_att_job` (`job_order_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `notifications` (
  `id` VARCHAR(128) NOT NULL,
  `recipient_user_id` VARCHAR(128) DEFAULT NULL,
  `recipient_role` VARCHAR(64) DEFAULT NULL,
  `module` VARCHAR(64) NOT NULL,
  `severity` ENUM('info', 'warning', 'critical') NOT NULL DEFAULT 'info',
  `title` VARCHAR(200) NOT NULL,
  `message` TEXT NOT NULL,
  `entity` VARCHAR(80) DEFAULT NULL,
  `entity_id` VARCHAR(128) DEFAULT NULL,
  `job_order_number` VARCHAR(128) DEFAULT NULL,
  `is_read` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_notif_recipient` (`recipient_user_id`, `is_read`),
  INDEX `idx_notif_job` (`job_order_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ====================================================================
-- 2. SALES, CUSTOMERS & OFFICIAL JOB ORDER MASTER
-- ====================================================================
CREATE TABLE IF NOT EXISTS `customers` (
  `id` VARCHAR(128) NOT NULL,
  `customer_code` VARCHAR(64) NOT NULL UNIQUE,
  `name` VARCHAR(180) NOT NULL,
  `brand` VARCHAR(150) DEFAULT NULL,
  `country` VARCHAR(80) DEFAULT NULL,
  `city` VARCHAR(80) DEFAULT NULL,
  `address` VARCHAR(255) DEFAULT NULL,
  `contact_phone` VARCHAR(60) DEFAULT NULL,
  `contact_email` VARCHAR(180) DEFAULT NULL,
  `quality_requirements_json` JSON DEFAULT NULL,
  `default_aql_level` VARCHAR(20) DEFAULT '1.5',
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `deleted_at` TIMESTAMP NULL DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_customers_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `orders` (
  `id` VARCHAR(128) NOT NULL,
  `job_order_number` VARCHAR(128) NOT NULL UNIQUE,
  `job_order_no` VARCHAR(128) NOT NULL UNIQUE,
  `date` VARCHAR(30) NOT NULL,
  `customer_id` VARCHAR(128) DEFAULT NULL,
  `client_name` VARCHAR(200) NOT NULL,
  `brand` VARCHAR(150) NOT NULL,
  `job_type` VARCHAR(80) NOT NULL DEFAULT 'Twist Bag',
  `printed_or_plain` ENUM('Printed', 'Plain') NOT NULL DEFAULT 'Printed',
  `delivery_type` ENUM('Direct', 'Scheduled', 'Export') NOT NULL DEFAULT 'Scheduled',
  `delivery_date` DATE DEFAULT NULL,
  `expected_delivery` DATE DEFAULT NULL,
  `deadline` DATE DEFAULT NULL,
  `sales_person` VARCHAR(120) NOT NULL DEFAULT '',
  `prepared_by` VARCHAR(120) NOT NULL DEFAULT '',
  `width` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `gast` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `length` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `sealing` DECIMAL(10,2) NOT NULL DEFAULT 2.00,
  `cylinder` VARCHAR(50) DEFAULT NULL,
  `paper_width` VARCHAR(50) DEFAULT NULL,
  `bag_description` VARCHAR(400) DEFAULT NULL,
  `paper_type` VARCHAR(120) DEFAULT NULL,
  `gmm2` INT DEFAULT NULL,
  `paper_color` ENUM('White', 'Brown', 'Wtk') NOT NULL DEFAULT 'White',
  `paper_brand` VARCHAR(120) DEFAULT NULL,
  `hand_type` VARCHAR(60) DEFAULT NULL,
  `hand_color` VARCHAR(60) DEFAULT NULL,
  `patch_color` VARCHAR(60) DEFAULT NULL,
  `number_of_colors` INT DEFAULT 0,
  `pantones` JSON DEFAULT NULL,
  `printing_coverage` DECIMAL(6,2) DEFAULT NULL,
  `print_status` ENUM('In House', 'OUT', 'Pending') NOT NULL DEFAULT 'In House',
  `is_external_printing` TINYINT(1) NOT NULL DEFAULT 0,
  `packaging_type` VARCHAR(80) DEFAULT 'Carton Box',
  `bags_per_pack` INT DEFAULT 500,
  `carton_width` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `carton_length` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `carton_height` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `carton_tolerance` DECIMAL(6,2) NOT NULL DEFAULT 1.50,
  `carton_dimension` VARCHAR(100) DEFAULT NULL,
  `pallet_dimension` VARCHAR(100) DEFAULT '120x100 cm',
  `bags_quantity` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `order_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `produced_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `remaining_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `total_weight_ton` DECIMAL(12,4) DEFAULT 0.0000,
  `cbm` DECIMAL(12,4) DEFAULT 0.0000,
  `cs_revised` TINYINT(1) NOT NULL DEFAULT 0,
  `revised_by` VARCHAR(120) DEFAULT NULL,
  `cs_rejected_reason` VARCHAR(500) DEFAULT NULL,
  `artwork` TINYINT(1) NOT NULL DEFAULT 0,
  `artwork_rejected_reason` VARCHAR(500) DEFAULT NULL,
  `plate_arrived` TINYINT(1) NOT NULL DEFAULT 0,
  `plate_rejected_reason` VARCHAR(500) DEFAULT NULL,
  `mrp` TINYINT(1) NOT NULL DEFAULT 0,
  `mrp_rejected_reason` VARCHAR(500) DEFAULT NULL,
  `requires_cs_approval` TINYINT(1) NOT NULL DEFAULT 1,
  `requires_artwork_approval` TINYINT(1) NOT NULL DEFAULT 1,
  `requires_mrp_approval` TINYINT(1) NOT NULL DEFAULT 1,
  `transferred_to_manufacturing` TINYINT(1) NOT NULL DEFAULT 0,
  `transferred_at` TIMESTAMP NULL DEFAULT NULL,
  `transferred_by` VARCHAR(120) DEFAULT NULL,
  `is_draft` TINYINT(1) NOT NULL DEFAULT 0,
  `is_cancelled` TINYINT(1) NOT NULL DEFAULT 0,
  `design_status` VARCHAR(80) DEFAULT 'New Awaiting',
  `status` VARCHAR(60) NOT NULL DEFAULT 'Waiting Materials',
  `production_status` ENUM('Not Started', 'In Progress', 'Completed', 'Over Production') NOT NULL DEFAULT 'Not Started',
  `phase` ENUM('Waiting', 'Printing', 'Converting', 'Completed') NOT NULL DEFAULT 'Waiting',
  `machine` VARCHAR(64) DEFAULT NULL,
  `comment` TEXT DEFAULT NULL,
  `deleted_at` TIMESTAMP NULL DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_orders_jon` (`job_order_number`),
  INDEX `idx_orders_client` (`client_name`),
  INDEX `idx_orders_status` (`status`),
  INDEX `idx_orders_delivery` (`delivery_date`),
  CONSTRAINT `fk_orders_customer` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sales_order_items` (
  `id` VARCHAR(128) NOT NULL,
  `order_id` VARCHAR(128) NOT NULL,
  `job_order_number` VARCHAR(128) NOT NULL,
  `product_id` VARCHAR(128) DEFAULT NULL,
  `description` VARCHAR(400) NOT NULL,
  `qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `unit` VARCHAR(20) NOT NULL DEFAULT 'PCS',
  `unit_price` DECIMAL(12,4) DEFAULT 0.0000,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_soi_order` (`order_id`),
  INDEX `idx_soi_jon` (`job_order_number`),
  CONSTRAINT `fk_soi_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Official Canonical Job Order Sequence & Master Registry (Atomic Generation)
CREATE TABLE IF NOT EXISTS `job_order_sequences` (
  `seq_year` CHAR(2) NOT NULL,
  `last_seq` INT UNSIGNED NOT NULL DEFAULT 1000,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`seq_year`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `job_orders` (
  `id` VARCHAR(128) NOT NULL,
  `job_order_number` VARCHAR(128) NOT NULL UNIQUE,
  `sales_order_id` VARCHAR(128) NOT NULL UNIQUE,
  `customer_id` VARCHAR(128) DEFAULT NULL,
  `customer_name` VARCHAR(200) NOT NULL,
  `printed_or_plain` ENUM('Printed', 'Plain') NOT NULL DEFAULT 'Printed',
  `target_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `status` VARCHAR(60) NOT NULL DEFAULT 'Created',
  `pre_production_qc_passed` TINYINT(1) NOT NULL DEFAULT 0,
  `final_qc_passed` TINYINT(1) NOT NULL DEFAULT 0,
  `quality_released` TINYINT(1) NOT NULL DEFAULT 0,
  `created_by` VARCHAR(120) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_jo_jon` (`job_order_number`),
  CONSTRAINT `fk_jo_order` FOREIGN KEY (`sales_order_id`) REFERENCES `orders` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_jo_customer` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `job_order_history` (
  `id` VARCHAR(128) NOT NULL,
  `job_order_id` VARCHAR(128) NOT NULL,
  `job_order_number` VARCHAR(128) NOT NULL,
  `event_type` VARCHAR(80) NOT NULL,
  `previous_status` VARCHAR(80) DEFAULT NULL,
  `new_status` VARCHAR(80) NOT NULL,
  `actor_name` VARCHAR(120) NOT NULL,
  `notes` VARCHAR(500) DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_joh_jon` (`job_order_number`),
  CONSTRAINT `fk_joh_jo` FOREIGN KEY (`job_order_id`) REFERENCES `job_orders` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
  INDEX `idx_oda_job` (`job_order_number`),
  CONSTRAINT `fk_oda_order` FOREIGN KEY (`cs_order_id`) REFERENCES `orders` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `customer_requirements` (
  `id` VARCHAR(128) NOT NULL,
  `customer_id` VARCHAR(128) DEFAULT NULL,
  `order_id` VARCHAR(128) DEFAULT NULL,
  `job_order_number` VARCHAR(128) DEFAULT NULL,
  `requirement_title` VARCHAR(200) NOT NULL,
  `requirement_details` TEXT NOT NULL,
  `is_mandatory_qc` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_creq_job` (`job_order_number`),
  CONSTRAINT `fk_creq_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `customer_approvals` (
  `id` VARCHAR(128) NOT NULL,
  `order_id` VARCHAR(128) NOT NULL,
  `job_order_number` VARCHAR(128) NOT NULL,
  `approval_type` ENUM('Artwork', 'GoldenSample', 'PreProduction', 'FinalSample') NOT NULL,
  `status` ENUM('Pending', 'Approved', 'Rejected') NOT NULL DEFAULT 'Pending',
  `approved_by` VARCHAR(150) DEFAULT NULL,
  `comments` VARCHAR(500) DEFAULT NULL,
  `decided_at` TIMESTAMP NULL DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_ca_job` (`job_order_number`),
  CONSTRAINT `fk_ca_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `cs_requests` (
  `id` VARCHAR(128) NOT NULL,
  `submitted_by` VARCHAR(120) NOT NULL,
  `status` ENUM('Pending', 'Answered', 'Rejected') NOT NULL DEFAULT 'Pending',
  `bag_type` VARCHAR(80) NOT NULL,
  `width` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `gast` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `length` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `gsm` INT NOT NULL DEFAULT 80,
  `bags_quantity` INT NOT NULL DEFAULT 0,
  `confirmed_order_id` VARCHAR(128) DEFAULT NULL,
  `cs_comment` TEXT DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `cs_complaints` (
  `id` VARCHAR(128) NOT NULL,
  `ticket_number` VARCHAR(64) NOT NULL UNIQUE,
  `order_id` VARCHAR(128) DEFAULT NULL,
  `job_order_number` VARCHAR(128) DEFAULT NULL,
  `client_name` VARCHAR(180) NOT NULL,
  `contact_phone` VARCHAR(60) DEFAULT NULL,
  `category` VARCHAR(100) NOT NULL,
  `severity` ENUM('Low', 'Medium', 'High', 'Critical') NOT NULL DEFAULT 'Medium',
  `description` TEXT NOT NULL,
  `status` ENUM('New', 'Under Review', 'Action Taken', 'Resolved', 'Closed') NOT NULL DEFAULT 'New',
  `assigned_to` VARCHAR(120) DEFAULT NULL,
  `reported_date` DATE NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_complaints_job` (`job_order_number`),
  CONSTRAINT `fk_csc_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ====================================================================
-- 3. ENGINEERING, PRODUCTS, BOM, ARTWORK & 3D BAG STUDIO
-- ====================================================================
CREATE TABLE IF NOT EXISTS `products` (
  `id` VARCHAR(128) NOT NULL,
  `product_code` VARCHAR(80) NOT NULL UNIQUE,
  `name` VARCHAR(220) NOT NULL,
  `customer_id` VARCHAR(128) DEFAULT NULL,
  `bag_type` VARCHAR(60) NOT NULL,
  `handle_type` VARCHAR(60) DEFAULT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_prod_customer` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `product_specifications` (
  `id` VARCHAR(128) NOT NULL,
  `product_id` VARCHAR(128) DEFAULT NULL,
  `order_id` VARCHAR(128) DEFAULT NULL,
  `job_order_number` VARCHAR(128) DEFAULT NULL,
  `width_cm` DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  `gusset_cm` DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  `length_cm` DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  `gsm` INT NOT NULL DEFAULT 80,
  `dimensional_tolerance_mm` DECIMAL(6,2) NOT NULL DEFAULT 3.00,
  `handle_pull_strength_kg` DECIMAL(6,2) DEFAULT NULL,
  `spec_status` ENUM('Draft', 'Approved', 'Superseded') NOT NULL DEFAULT 'Draft',
  `approved_by` VARCHAR(120) DEFAULT NULL,
  `approved_at` TIMESTAMP NULL DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_pspec_job` (`job_order_number`),
  CONSTRAINT `fk_pspec_prod` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_pspec_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `product_versions` (
  `id` VARCHAR(128) NOT NULL,
  `product_id` VARCHAR(128) NOT NULL,
  `version_number` INT NOT NULL DEFAULT 1,
  `change_notes` VARCHAR(500) DEFAULT NULL,
  `created_by` VARCHAR(120) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_pv_prod` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `bill_of_materials` (
  `id` VARCHAR(128) NOT NULL,
  `product_id` VARCHAR(128) DEFAULT NULL,
  `order_id` VARCHAR(128) DEFAULT NULL,
  `job_order_number` VARCHAR(128) DEFAULT NULL,
  `status` ENUM('Draft', 'Approved') NOT NULL DEFAULT 'Draft',
  `created_by` VARCHAR(120) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_bom_job` (`job_order_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `bom_items` (
  `id` VARCHAR(128) NOT NULL,
  `bom_id` VARCHAR(128) NOT NULL,
  `item_id` VARCHAR(128) DEFAULT NULL,
  `item_code` VARCHAR(80) NOT NULL,
  `item_name` VARCHAR(255) NOT NULL,
  `required_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `unit` VARCHAR(20) NOT NULL DEFAULT 'KG',
  `scrap_allowance_pct` DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_bomi_bom` FOREIGN KEY (`bom_id`) REFERENCES `bill_of_materials` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `artwork_versions` (
  `id` VARCHAR(128) NOT NULL,
  `cs_order_id` VARCHAR(128) NOT NULL,
  `job_order_number` VARCHAR(128) NOT NULL,
  `version_number` INT NOT NULL,
  `files_json` JSON NOT NULL,
  `notes` VARCHAR(500) DEFAULT NULL,
  `approval_status` ENUM('Pending', 'Approved', 'Rejected') NOT NULL DEFAULT 'Pending',
  `created_by` VARCHAR(120) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_art_job` (`job_order_number`),
  CONSTRAINT `fk_art_order` FOREIGN KEY (`cs_order_id`) REFERENCES `orders` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `artwork_approvals` (
  `id` VARCHAR(128) NOT NULL,
  `artwork_version_id` VARCHAR(128) NOT NULL,
  `job_order_number` VARCHAR(128) NOT NULL,
  `status` ENUM('Pending', 'Approved', 'Rejected') NOT NULL DEFAULT 'Pending',
  `approver_name` VARCHAR(120) DEFAULT NULL,
  `comments` VARCHAR(500) DEFAULT NULL,
  `decided_at` TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_aa_art` FOREIGN KEY (`artwork_version_id`) REFERENCES `artwork_versions` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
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

-- ====================================================================
-- 4. PLANNING & PRODUCTION
-- ====================================================================
CREATE TABLE IF NOT EXISTS `machines` (
  `id` VARCHAR(64) NOT NULL,
  `name` VARCHAR(80) NOT NULL UNIQUE,
  `type` VARCHAR(40) NOT NULL,
  `category` ENUM('Printing', 'Converting', 'Slitting') NOT NULL DEFAULT 'Converting',
  `daily_capacity_pcs` INT NOT NULL DEFAULT 0,
  `speed_mpm` DECIMAL(8,2) DEFAULT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `planning_jobs` (
  `id` VARCHAR(128) NOT NULL,
  `order_id` VARCHAR(128) DEFAULT NULL,
  `job_order_number` VARCHAR(128) NOT NULL,
  `cs_order_id` VARCHAR(128) DEFAULT NULL,
  `sales_order_id` VARCHAR(128) DEFAULT NULL,
  `printed_or_plain` ENUM('Printed', 'Plain') NOT NULL DEFAULT 'Printed',
  `po_number` VARCHAR(64) DEFAULT NULL,
  `customer` VARCHAR(200) NOT NULL,
  `bag_description` VARCHAR(400) NOT NULL,
  `qty_bags` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `on_hand` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `produced_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `scrap_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `progress_percent` DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  `job_order_date` VARCHAR(30) NOT NULL,
  `delivery_type` ENUM('Direct', 'Scheduled', 'Export') NOT NULL DEFAULT 'Scheduled',
  `delivery_date` DATE NOT NULL,
  `deadline` DATE NOT NULL,
  `cylinder` VARCHAR(50) NOT NULL DEFAULT '30',
  `bag_type` VARCHAR(50) NOT NULL DEFAULT 'Bag',
  `hand_color` VARCHAR(50) DEFAULT 'White',
  `machine` VARCHAR(64) DEFAULT NULL,
  `converting_machine` VARCHAR(64) DEFAULT NULL,
  `slitting_machine` VARCHAR(64) DEFAULT NULL,
  `status` ENUM('Unscheduled', 'Printing', 'Converting', 'Completed') NOT NULL DEFAULT 'Unscheduled',
  `production_status` ENUM('Not Started', 'In Progress', 'Completed', 'Over Production') NOT NULL DEFAULT 'Not Started',
  `print_status` ENUM('In House', 'OUT', 'Pending') NOT NULL DEFAULT 'In House',
  `is_external_printing` TINYINT(1) NOT NULL DEFAULT 0,
  `carton_width` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `carton_length` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `carton_height` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `carton_tolerance` DECIMAL(6,2) DEFAULT 1.50,
  `cartons_needed` INT NOT NULL DEFAULT 0,
  `cartons_reserved` INT NOT NULL DEFAULT 0,
  `carton_stock_available` INT NOT NULL DEFAULT 0,
  `paper_stock_available` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `paper_stock_reserved` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `material_reservation_status` ENUM('Reserved', 'Partial', 'Not Reserved') NOT NULL DEFAULT 'Not Reserved',
  `mrp_paper_ready` TINYINT(1) NOT NULL DEFAULT 0,
  `mrp_carton_ready` TINYINT(1) NOT NULL DEFAULT 0,
  `is_high_risk` TINYINT(1) NOT NULL DEFAULT 0,
  `risk_reason` VARCHAR(255) DEFAULT NULL,
  `days_remaining` INT DEFAULT NULL,
  `deleted_at` TIMESTAMP NULL DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_pj_jon` (`job_order_number`),
  INDEX `idx_pj_status` (`status`),
  INDEX `idx_pj_deadline` (`deadline`),
  CONSTRAINT `fk_planning_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `production_orders` (
  `id` VARCHAR(128) NOT NULL,
  `job_order_number` VARCHAR(128) NOT NULL,
  `planning_job_id` VARCHAR(128) NOT NULL,
  `stage` ENUM('Printing', 'Slitting', 'Converting', 'Packing') NOT NULL,
  `machine_name` VARCHAR(64) DEFAULT NULL,
  `target_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `completed_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `status` ENUM('Pending', 'Ready', 'In Progress', 'On Hold', 'Completed') NOT NULL DEFAULT 'Pending',
  `pre_prod_qc_id` VARCHAR(128) DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_po_jon` (`job_order_number`),
  CONSTRAINT `fk_prodord_pj` FOREIGN KEY (`planning_job_id`) REFERENCES `planning_jobs` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `production_operations` (
  `id` VARCHAR(128) NOT NULL,
  `production_order_id` VARCHAR(128) NOT NULL,
  `job_order_number` VARCHAR(128) NOT NULL,
  `operation_name` VARCHAR(80) NOT NULL,
  `sequence_no` INT NOT NULL DEFAULT 1,
  `machine_id` VARCHAR(64) DEFAULT NULL,
  `status` ENUM('Pending', 'In Progress', 'QC Hold', 'Completed') NOT NULL DEFAULT 'Pending',
  `started_at` TIMESTAMP NULL DEFAULT NULL,
  `completed_at` TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  INDEX `idx_pop_jon` (`job_order_number`),
  CONSTRAINT `fk_pop_po` FOREIGN KEY (`production_order_id`) REFERENCES `production_orders` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `machine_schedules` (
  `id` VARCHAR(128) NOT NULL,
  `machine_id` VARCHAR(64) NOT NULL,
  `planning_job_id` VARCHAR(128) NOT NULL,
  `job_order_number` VARCHAR(128) NOT NULL,
  `planned_start` DATETIME NOT NULL,
  `planned_end` DATETIME NOT NULL,
  `priority` INT NOT NULL DEFAULT 100,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_ms_machine` FOREIGN KEY (`machine_id`) REFERENCES `machines` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_ms_job` FOREIGN KEY (`planning_job_id`) REFERENCES `planning_jobs` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `planning_configurations` (
  `id` VARCHAR(64) NOT NULL,
  `config_json` JSON NOT NULL,
  `updated_by` VARCHAR(120) DEFAULT NULL,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `schedule_shift_logs` (
  `id` VARCHAR(128) NOT NULL,
  `job_order_number` VARCHAR(128) NOT NULL,
  `machine` VARCHAR(64) NOT NULL,
  `prev_edd` VARCHAR(40) DEFAULT NULL,
  `current_edd` VARCHAR(40) DEFAULT NULL,
  `delta_days` INT NOT NULL DEFAULT 0,
  `cause` VARCHAR(80) NOT NULL,
  `comment` VARCHAR(300) DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `production_capacity` (
  `id` VARCHAR(128) NOT NULL,
  `machine_id` VARCHAR(64) NOT NULL,
  `capacity_date` DATE NOT NULL,
  `available_hours` DECIMAL(6,2) NOT NULL DEFAULT 16.00,
  `allocated_hours` DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_pcap_date` (`machine_id`, `capacity_date`),
  CONSTRAINT `fk_pcap_machine` FOREIGN KEY (`machine_id`) REFERENCES `machines` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `production_shift_logs` (
  `id` VARCHAR(128) NOT NULL,
  `job_id` VARCHAR(128) NOT NULL,
  `job_order_number` VARCHAR(128) DEFAULT NULL,
  `stage` ENUM('Printing', 'Slitting', 'Converting') NOT NULL DEFAULT 'Converting',
  `date` DATE NOT NULL,
  `shift` ENUM('Shift A', 'Shift B', 'Shift C') NOT NULL,
  `operator` VARCHAR(120) NOT NULL,
  `quantity` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `scrap` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `machine` VARCHAR(64) NOT NULL,
  `notes` VARCHAR(500) DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_shift_job` (`job_id`),
  INDEX `idx_shift_jon` (`job_order_number`),
  CONSTRAINT `fk_shift_job` FOREIGN KEY (`job_id`) REFERENCES `planning_jobs` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `production_records` (
  `id` VARCHAR(128) NOT NULL,
  `job_order_number` VARCHAR(128) NOT NULL,
  `production_order_id` VARCHAR(128) DEFAULT NULL,
  `machine_name` VARCHAR(64) NOT NULL,
  `batch_number` VARCHAR(80) DEFAULT NULL,
  `produced_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `scrap_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `recorded_by` VARCHAR(120) NOT NULL,
  `recorded_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_prec_jon` (`job_order_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `scrap_records` (
  `id` VARCHAR(128) NOT NULL,
  `job_order_number` VARCHAR(128) NOT NULL,
  `stage` VARCHAR(64) NOT NULL,
  `machine_name` VARCHAR(64) DEFAULT NULL,
  `item_id` VARCHAR(128) DEFAULT NULL,
  `scrap_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `unit` VARCHAR(20) NOT NULL DEFAULT 'KG',
  `reason` VARCHAR(300) NOT NULL,
  `recorded_by` VARCHAR(120) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_scrap_jon` (`job_order_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `rework_records` (
  `id` VARCHAR(128) NOT NULL,
  `job_order_number` VARCHAR(128) NOT NULL,
  `source_ncr_id` VARCHAR(128) DEFAULT NULL,
  `rework_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `completed_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `status` ENUM('Open', 'In Progress', 'Completed', 'Rejected') NOT NULL DEFAULT 'Open',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_rwk_jon` (`job_order_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ====================================================================
-- 5. SUPPLIERS, MRP, PURCHASING & WAREHOUSE (WMS)
-- ====================================================================
CREATE TABLE IF NOT EXISTS `suppliers` (
  `id` VARCHAR(128) NOT NULL,
  `supplier_code` VARCHAR(64) NOT NULL UNIQUE,
  `name` VARCHAR(180) NOT NULL,
  `origin` ENUM('Local', 'Foreign') NOT NULL DEFAULT 'Local',
  `contact_email` VARCHAR(180) DEFAULT NULL,
  `contact_phone` VARCHAR(60) DEFAULT NULL,
  `quality_score` DECIMAL(5,2) NOT NULL DEFAULT 100.00,
  `is_approved` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `warehouses` (
  `id` VARCHAR(128) NOT NULL,
  `code` VARCHAR(40) NOT NULL UNIQUE,
  `name` VARCHAR(150) NOT NULL,
  `warehouse_type` VARCHAR(60) NOT NULL DEFAULT 'General',
  `is_quarantine` TINYINT(1) NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `warehouse_locations` (
  `id` VARCHAR(128) NOT NULL,
  `warehouse_id` VARCHAR(128) NOT NULL,
  `code` VARCHAR(60) NOT NULL,
  `name` VARCHAR(150) NOT NULL,
  `zone_type` ENUM('Storage', 'Receiving', 'Quarantine', 'Staging', 'FG', 'Dispatch') NOT NULL DEFAULT 'Storage',
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_wh_loc_code` (`warehouse_id`, `code`),
  CONSTRAINT `fk_whloc_wh` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `item_categories` (
  `id` VARCHAR(64) NOT NULL,
  `name` VARCHAR(100) NOT NULL UNIQUE,
  `requires_iqc` TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `units_of_measure` (
  `id` VARCHAR(64) NOT NULL,
  `code` VARCHAR(20) NOT NULL UNIQUE,
  `name` VARCHAR(80) NOT NULL,
  `dimension` VARCHAR(40) NOT NULL,
  `base_uom` VARCHAR(20) NOT NULL,
  `factor_to_base` DECIMAL(12,6) NOT NULL DEFAULT 1.000000,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `warehouse_items` (
  `id` VARCHAR(128) NOT NULL,
  `item_code` VARCHAR(80) NOT NULL UNIQUE,
  `sku` VARCHAR(80) NOT NULL,
  `name` VARCHAR(300) NOT NULL,
  `category` VARCHAR(80) NOT NULL DEFAULT 'Raw Materials',
  `base_unit` VARCHAR(20) NOT NULL DEFAULT 'KG',
  `min_stock_level` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `reorder_level` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `unit_cost` DECIMAL(14,4) NOT NULL DEFAULT 0.0000,
  `gsm` INT DEFAULT NULL,
  `width_cm` DECIMAL(8,2) DEFAULT NULL,
  `color` VARCHAR(40) DEFAULT NULL,
  `requires_iqc` TINYINT(1) NOT NULL DEFAULT 1,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_wi_category` (`category`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `inventory_lots` (
  `id` VARCHAR(128) NOT NULL,
  `lot_number` VARCHAR(80) NOT NULL UNIQUE,
  `item_id` VARCHAR(128) NOT NULL,
  `warehouse_id` VARCHAR(128) NOT NULL,
  `location_id` VARCHAR(128) DEFAULT NULL,
  `supplier_id` VARCHAR(128) DEFAULT NULL,
  `qty_received` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `qty_available` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `qty_held` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `qc_status` ENUM('Pending IQC', 'Accepted', 'Partially Accepted', 'On Hold', 'Rejected') NOT NULL DEFAULT 'Pending IQC',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_lot_item` (`item_id`),
  CONSTRAINT `fk_lot_item` FOREIGN KEY (`item_id`) REFERENCES `warehouse_items` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_lot_wh` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `inventory_balances` (
  `id` VARCHAR(160) NOT NULL,
  `warehouse_id` VARCHAR(128) NOT NULL,
  `item_id` VARCHAR(128) NOT NULL,
  `on_hand_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `reserved_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `quality_hold_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `available_qty` DECIMAL(14,3) GENERATED ALWAYS AS (GREATEST(0, `on_hand_qty` - `reserved_qty` - `quality_hold_qty`)) STORED,
  `unit_cost` DECIMAL(14,4) NOT NULL DEFAULT 0.0000,
  `last_tx_id` VARCHAR(128) DEFAULT NULL,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_bal_wh_item` (`warehouse_id`, `item_id`),
  CONSTRAINT `fk_bal_wh` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_bal_item` FOREIGN KEY (`item_id`) REFERENCES `warehouse_items` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `wms_inventory_transactions` (
  `id` VARCHAR(128) NOT NULL,
  `tx_number` VARCHAR(80) NOT NULL UNIQUE,
  `tx_type` VARCHAR(40) NOT NULL,
  `item_id` VARCHAR(128) NOT NULL,
  `warehouse_id` VARCHAR(128) NOT NULL,
  `location_id` VARCHAR(128) DEFAULT NULL,
  `lot_id` VARCHAR(128) DEFAULT NULL,
  `job_order_number` VARCHAR(128) DEFAULT NULL,
  `qty_in` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `qty_out` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `balance_after` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `ref_doc_type` VARCHAR(60) DEFAULT NULL,
  `ref_doc_id` VARCHAR(128) DEFAULT NULL,
  `idempotency_key` VARCHAR(128) DEFAULT NULL UNIQUE,
  `created_by` VARCHAR(120) DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_wms_tx_job` (`job_order_number`),
  INDEX `idx_wms_tx_item` (`item_id`, `warehouse_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `material_requirements` (
  `id` VARCHAR(128) NOT NULL,
  `job_order_number` VARCHAR(128) NOT NULL,
  `item_id` VARCHAR(128) NOT NULL,
  `gross_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `reserved_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `net_shortage_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `status` ENUM('Pending', 'Covered', 'Shortage', 'PR Raised') NOT NULL DEFAULT 'Pending',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_mreq_jon` (`job_order_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `material_reservations` (
  `id` VARCHAR(128) NOT NULL,
  `reservation_number` VARCHAR(80) NOT NULL UNIQUE,
  `job_order_number` VARCHAR(128) NOT NULL,
  `sales_order_id` VARCHAR(128) DEFAULT NULL,
  `item_id` VARCHAR(128) NOT NULL,
  `warehouse_id` VARCHAR(128) NOT NULL,
  `reserved_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `issued_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `remaining_reserved_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `status` ENUM('Active', 'Partially Issued', 'Fulfilled', 'Released', 'Cancelled') NOT NULL DEFAULT 'Active',
  `created_by` VARCHAR(120) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_mres_jon` (`job_order_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `mrp_purchase_requests` (
  `id` VARCHAR(128) NOT NULL,
  `request_number` VARCHAR(80) NOT NULL UNIQUE,
  `job_order_number` VARCHAR(128) DEFAULT NULL,
  `item_id` VARCHAR(128) NOT NULL,
  `requested_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `converted_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `status` ENUM('Pending', 'Approved', 'PO Created', 'Received', 'Cancelled') NOT NULL DEFAULT 'Pending',
  `requested_by` VARCHAR(120) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_mpr_jon` (`job_order_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `purchase_orders` (
  `id` VARCHAR(128) NOT NULL,
  `po_number` VARCHAR(80) NOT NULL UNIQUE,
  `supplier_id` VARCHAR(128) DEFAULT NULL,
  `supplier_name` VARCHAR(180) DEFAULT NULL,
  `job_order_number` VARCHAR(128) DEFAULT NULL,
  `origin` ENUM('Local', 'Foreign') NOT NULL DEFAULT 'Local',
  `expected_date` DATE DEFAULT NULL,
  `status` ENUM('Open', 'Partial', 'Received', 'Cancelled') NOT NULL DEFAULT 'Open',
  `created_by` VARCHAR(120) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_po_jon` (`job_order_number`),
  CONSTRAINT `fk_po_supplier` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `purchase_order_items` (
  `id` VARCHAR(128) NOT NULL,
  `purchase_order_id` VARCHAR(128) NOT NULL,
  `item_id` VARCHAR(128) NOT NULL,
  `ordered_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `received_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `unit` VARCHAR(20) NOT NULL DEFAULT 'KG',
  `unit_price` DECIMAL(14,4) NOT NULL DEFAULT 0.0000,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_poi_po` FOREIGN KEY (`purchase_order_id`) REFERENCES `purchase_orders` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `goods_receipts` (
  `id` VARCHAR(128) NOT NULL,
  `receipt_number` VARCHAR(80) NOT NULL UNIQUE,
  `purchase_order_id` VARCHAR(128) DEFAULT NULL,
  `supplier_id` VARCHAR(128) DEFAULT NULL,
  `warehouse_id` VARCHAR(128) NOT NULL,
  `job_order_number` VARCHAR(128) DEFAULT NULL,
  `received_date` DATE NOT NULL,
  `status` ENUM('Draft', 'Pending IQC', 'Partially Received', 'Approved', 'Rejected') NOT NULL DEFAULT 'Pending IQC',
  `created_by` VARCHAR(120) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_gr_jon` (`job_order_number`),
  CONSTRAINT `fk_gr_wh` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `goods_receipt_lines` (
  `id` VARCHAR(128) NOT NULL,
  `goods_receipt_id` VARCHAR(128) NOT NULL,
  `item_id` VARCHAR(128) NOT NULL,
  `lot_id` VARCHAR(128) DEFAULT NULL,
  `expected_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `accepted_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `rejected_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `hold_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `unit` VARCHAR(20) NOT NULL DEFAULT 'KG',
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_grl_gr` FOREIGN KEY (`goods_receipt_id`) REFERENCES `goods_receipts` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `goods_issues` (
  `id` VARCHAR(128) NOT NULL,
  `issue_number` VARCHAR(80) NOT NULL UNIQUE,
  `job_order_number` VARCHAR(128) NOT NULL,
  `warehouse_id` VARCHAR(128) NOT NULL,
  `issue_date` DATE NOT NULL,
  `status` ENUM('Pending Approval', 'Partially Issued', 'Issued', 'Cancelled') NOT NULL DEFAULT 'Pending Approval',
  `created_by` VARCHAR(120) NOT NULL,
  `approved_by` VARCHAR(120) DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_gi_jon` (`job_order_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `stock_transfers` (
  `id` VARCHAR(128) NOT NULL,
  `transfer_number` VARCHAR(80) NOT NULL UNIQUE,
  `from_warehouse_id` VARCHAR(128) NOT NULL,
  `to_warehouse_id` VARCHAR(128) NOT NULL,
  `status` ENUM('Draft', 'In Transit', 'Partially Received', 'Completed', 'Cancelled') NOT NULL DEFAULT 'Draft',
  `created_by` VARCHAR(120) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `paper_reels` (
  `id` VARCHAR(128) NOT NULL,
  `reel_number` VARCHAR(80) NOT NULL UNIQUE,
  `item_id` VARCHAR(128) NOT NULL,
  `warehouse_id` VARCHAR(128) NOT NULL,
  `supplier_name` VARCHAR(180) DEFAULT NULL,
  `batch_number` VARCHAR(80) DEFAULT NULL,
  `gsm` INT NOT NULL DEFAULT 0,
  `width_cm` DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  `original_weight_kg` DECIMAL(12,3) NOT NULL DEFAULT 0.000,
  `remaining_weight_kg` DECIMAL(12,3) NOT NULL DEFAULT 0.000,
  `reserved_weight_kg` DECIMAL(12,3) NOT NULL DEFAULT 0.000,
  `status` ENUM('Available', 'Reserved', 'Partially Consumed', 'Consumed', 'Quarantined', 'Rejected') NOT NULL DEFAULT 'Available',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_reel_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `wip_inventory` (
  `id` VARCHAR(128) NOT NULL,
  `wip_number` VARCHAR(80) NOT NULL UNIQUE,
  `job_order_number` VARCHAR(128) NOT NULL,
  `item_id` VARCHAR(128) NOT NULL,
  `stage` VARCHAR(60) NOT NULL,
  `quantity` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `waste_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `hold_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `unit` VARCHAR(20) NOT NULL DEFAULT 'KG',
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_wip_jon` (`job_order_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `production_receipts` (
  `id` VARCHAR(128) NOT NULL,
  `receipt_number` VARCHAR(80) NOT NULL UNIQUE,
  `job_order_number` VARCHAR(128) NOT NULL,
  `item_id` VARCHAR(128) NOT NULL,
  `warehouse_id` VARCHAR(128) NOT NULL,
  `produced_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `accepted_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `rejected_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `qc_status` ENUM('Pending QC', 'Quality Hold', 'Approved', 'Rejected') NOT NULL DEFAULT 'Pending QC',
  `receipt_date` DATE NOT NULL,
  `created_by` VARCHAR(120) NOT NULL,
  `approved_by` VARCHAR(120) DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_preceipt_jon` (`job_order_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `finished_goods_lots` (
  `id` VARCHAR(128) NOT NULL,
  `lot_number` VARCHAR(80) NOT NULL UNIQUE,
  `job_order_number` VARCHAR(128) NOT NULL,
  `item_id` VARCHAR(128) NOT NULL,
  `warehouse_id` VARCHAR(128) NOT NULL,
  `qty_total` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `qty_released` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `qty_held` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `release_status` ENUM('Pending', 'Approved', 'On Hold', 'Rejected', 'Revoked') NOT NULL DEFAULT 'Pending',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_fglot_jon` (`job_order_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `finished_goods_deliveries` (
  `id` VARCHAR(128) NOT NULL,
  `delivery_number` VARCHAR(80) NOT NULL UNIQUE,
  `job_order_number` VARCHAR(128) NOT NULL,
  `sales_order_id` VARCHAR(128) DEFAULT NULL,
  `item_id` VARCHAR(128) NOT NULL,
  `warehouse_id` VARCHAR(128) NOT NULL,
  `quality_release_id` VARCHAR(128) DEFAULT NULL,
  `reserved_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `dispatched_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `delivered_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `status` ENUM('Reserved', 'Partially Dispatched', 'Dispatched', 'Delivered', 'Cancelled') NOT NULL DEFAULT 'Reserved',
  `delivery_date` DATE NOT NULL,
  `created_by` VARCHAR(120) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_fgd_jon` (`job_order_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Legacy summary mirror retained solely for backward compatibility with older reports
CREATE TABLE IF NOT EXISTS `warehouse_stock` (
  `id` VARCHAR(128) NOT NULL,
  `category` VARCHAR(60) NOT NULL,
  `item_code` VARCHAR(100) NOT NULL UNIQUE,
  `description` VARCHAR(255) NOT NULL,
  `total_stock` INT NOT NULL DEFAULT 0,
  `reserved_stock` INT NOT NULL DEFAULT 0,
  `available_stock` INT GENERATED ALWAYS AS (`total_stock` - `reserved_stock`) STORED,
  `unit` VARCHAR(20) NOT NULL DEFAULT 'Units',
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ====================================================================
-- 6. COMPLETE QUALITY MANAGEMENT SYSTEM (17 CORE QMS TABLES)
-- ====================================================================

-- QMS 1: quality_standards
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
  PRIMARY KEY (`id`),
  INDEX `idx_qs_stage` (`stage`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- QMS 2: inspection_plans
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
  PRIMARY KEY (`id`),
  INDEX `idx_ip_stage` (`stage`),
  CONSTRAINT `fk_ip_std` FOREIGN KEY (`standard_id`) REFERENCES `quality_standards` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- QMS 3: inspection_plan_items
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
  INDEX `idx_ipi_plan` (`inspection_plan_id`),
  CONSTRAINT `fk_ipi_plan` FOREIGN KEY (`inspection_plan_id`) REFERENCES `inspection_plans` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- QMS 4: defect_categories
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
  PRIMARY KEY (`id`),
  INDEX `idx_def_code` (`defect_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- QMS 5: quality_inspections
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
  INDEX `idx_qi_fglot` (`finished_goods_lot_id`),
  CONSTRAINT `fk_qi_plan` FOREIGN KEY (`inspection_plan_id`) REFERENCES `inspection_plans` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- QMS 6: inspection_samples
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
  INDEX `idx_isamp_insp` (`inspection_id`),
  CONSTRAINT `fk_isamp_insp` FOREIGN KEY (`inspection_id`) REFERENCES `quality_inspections` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- QMS 7: inspection_results (immutable append-only history per check parameter)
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
  INDEX `idx_ires_defect` (`defect_code`),
  CONSTRAINT `fk_ires_insp` FOREIGN KEY (`inspection_id`) REFERENCES `quality_inspections` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- QMS 8: quality_nonconformances (NCR)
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
  INDEX `idx_ncr_insp` (`inspection_id`),
  INDEX `idx_ncr_defect` (`defect_code`),
  CONSTRAINT `fk_ncr_insp` FOREIGN KEY (`inspection_id`) REFERENCES `quality_inspections` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- QMS 9: quality_holds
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
  INDEX `idx_qhold_status` (`status`),
  INDEX `idx_qhold_lot` (`material_lot_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- QMS 10: quality_dispositions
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
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_qdisp_ncr` FOREIGN KEY (`ncr_id`) REFERENCES `quality_nonconformances` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- QMS 11: quality_rework_orders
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
  INDEX `idx_qrwk_job` (`job_order_number`),
  CONSTRAINT `fk_qrwk_ncr` FOREIGN KEY (`ncr_id`) REFERENCES `quality_nonconformances` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- QMS 12: quality_capa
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
  INDEX `idx_capa_due` (`due_date`),
  INDEX `idx_capa_status` (`status`),
  INDEX `idx_capa_job` (`job_order_number`),
  CONSTRAINT `fk_capa_ncr` FOREIGN KEY (`ncr_id`) REFERENCES `quality_nonconformances` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- QMS 13: quality_capa_actions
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
  INDEX `idx_capaa_due` (`due_date`),
  CONSTRAINT `fk_capaa_capa` FOREIGN KEY (`capa_id`) REFERENCES `quality_capa` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- QMS 14: quality_releases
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
  INDEX `idx_qrel_job` (`job_order_number`),
  INDEX `idx_qrel_fglot` (`finished_goods_lot_id`),
  CONSTRAINT `fk_qrel_insp` FOREIGN KEY (`fqc_inspection_id`) REFERENCES `quality_inspections` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- QMS 15: quality_certificates (Certificate of Analysis / CoA)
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
  INDEX `idx_qcert_job` (`job_order_number`),
  CONSTRAINT `fk_qcert_rel` FOREIGN KEY (`quality_release_id`) REFERENCES `quality_releases` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- QMS 16: supplier_quality_ratings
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
  PRIMARY KEY (`id`),
  INDEX `idx_sqr_supplier` (`supplier_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- QMS 17: customer_quality_complaints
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

-- ====================================================================
-- 7. SHIPPING, CONTAINERS & DISPATCH VALIDATION
-- ====================================================================
CREATE TABLE IF NOT EXISTS `export_containers` (
  `id` VARCHAR(128) NOT NULL,
  `customer` VARCHAR(200) NOT NULL,
  `port_description` VARCHAR(200) DEFAULT NULL,
  `size` VARCHAR(40) NOT NULL,
  `packing_type` VARCHAR(40) DEFAULT 'Palletized',
  `max_pallets` INT NOT NULL DEFAULT 21,
  `current_pallets` DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  `status` ENUM('Palletized', 'Active', 'Shipped') NOT NULL DEFAULT 'Active',
  `expected_ship_date` DATE DEFAULT NULL,
  `shipped_date` DATE DEFAULT NULL,
  `assigned_orders_json` JSON DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `container_loading_plans` (
  `id` VARCHAR(128) NOT NULL,
  `plan_code` VARCHAR(100) NOT NULL UNIQUE,
  `container_type` VARCHAR(60) NOT NULL,
  `total_boxes` INT NOT NULL DEFAULT 0,
  `total_weight_kg` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `space_utilization_percent` DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  `cog_axle_status` VARCHAR(60) DEFAULT 'Balanced',
  `items_manifest` JSON NOT NULL,
  `created_by` VARCHAR(120) DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `shipments` (
  `id` VARCHAR(128) NOT NULL,
  `shipment_number` VARCHAR(80) NOT NULL UNIQUE,
  `export_container_id` VARCHAR(128) DEFAULT NULL,
  `customer_name` VARCHAR(200) NOT NULL,
  `vehicle_or_container` VARCHAR(120) DEFAULT NULL,
  `status` ENUM('Preparing', 'Quality Verified', 'Dispatched', 'Delivered', 'Cancelled') NOT NULL DEFAULT 'Preparing',
  `dispatched_at` TIMESTAMP NULL DEFAULT NULL,
  `created_by` VARCHAR(120) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `shipment_items` (
  `id` VARCHAR(128) NOT NULL,
  `shipment_id` VARCHAR(128) NOT NULL,
  `job_order_number` VARCHAR(128) NOT NULL,
  `finished_goods_lot_id` VARCHAR(128) DEFAULT NULL,
  `quality_release_id` VARCHAR(128) NOT NULL,
  `qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `unit` VARCHAR(20) NOT NULL DEFAULT 'PCS',
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_shipi_ship` FOREIGN KEY (`shipment_id`) REFERENCES `shipments` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_shipi_rel` FOREIGN KEY (`quality_release_id`) REFERENCES `quality_releases` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `dispatch_inspections` (
  `id` VARCHAR(128) NOT NULL,
  `shipment_id` VARCHAR(128) NOT NULL,
  `quality_release_id` VARCHAR(128) NOT NULL,
  `passed` TINYINT(1) NOT NULL DEFAULT 0,
  `inspector_name` VARCHAR(120) NOT NULL,
  `notes` VARCHAR(400) DEFAULT NULL,
  `inspected_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_dinsp_ship` FOREIGN KEY (`shipment_id`) REFERENCES `shipments` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_dinsp_rel` FOREIGN KEY (`quality_release_id`) REFERENCES `quality_releases` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `delivery_confirmations` (
  `id` VARCHAR(128) NOT NULL,
  `shipment_id` VARCHAR(128) NOT NULL,
  `job_order_number` VARCHAR(128) NOT NULL,
  `delivered_qty` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `received_by_customer` VARCHAR(150) DEFAULT NULL,
  `confirmed_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_dconf_ship` FOREIGN KEY (`shipment_id`) REFERENCES `shipments` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;
