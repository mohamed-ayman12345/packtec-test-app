-- ====================================================================
-- PackTec ERP & Operations - MySQL Database Schema
-- Production Ready Schema for Paper Converting, Planning, CS & Warehouse
-- Compatible with MySQL 5.7+, MySQL 8.0+, MariaDB 10.3+
-- Engine: InnoDB | Charset: utf8mb4 | Collation: utf8mb4_unicode_ci
-- ====================================================================

CREATE DATABASE IF NOT EXISTS `packtec_erp` 
  DEFAULT CHARACTER SET utf8mb4 
  DEFAULT COLLATE utf8mb4_unicode_ci;

USE `packtec_erp`;

SET FOREIGN_KEY_CHECKS = 0;

-- --------------------------------------------------------------------
-- 1. Table: users
-- --------------------------------------------------------------------
DROP TABLE IF EXISTS `users`;
CREATE TABLE `users` (
  `id` VARCHAR(50) NOT NULL,
  `username` VARCHAR(100) NOT NULL,
  `email` VARCHAR(150) NOT NULL UNIQUE,
  `password_hash` VARCHAR(255) NOT NULL,
  `role` ENUM('Admin', 'Plant Planner', 'Sales Manager', 'Quality Lead', 'Production Sup') NOT NULL DEFAULT 'Plant Planner',
  `department` VARCHAR(100) NOT NULL DEFAULT 'Operations',
  `initials` VARCHAR(10) DEFAULT 'MA',
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_users_email` (`email`),
  INDEX `idx_users_role` (`role`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------------------
-- 2. Table: clients
-- --------------------------------------------------------------------
DROP TABLE IF EXISTS `clients`;
CREATE TABLE `clients` (
  `id` VARCHAR(50) NOT NULL,
  `client_code` VARCHAR(50) NOT NULL UNIQUE,
  `name` VARCHAR(150) NOT NULL,
  `brand` VARCHAR(150) NOT NULL,
  `country` VARCHAR(80) DEFAULT 'Egypt',
  `city` VARCHAR(80) DEFAULT 'Cairo',
  `location` VARCHAR(255) DEFAULT NULL,
  `contact_phone` VARCHAR(50) DEFAULT NULL,
  `contact_email` VARCHAR(150) DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_clients_name` (`name`),
  INDEX `idx_clients_brand` (`brand`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------------------
-- 3. Table: orders (Customer Service & Sales Orders)
-- --------------------------------------------------------------------
DROP TABLE IF EXISTS `orders`;
CREATE TABLE `orders` (
  `id` VARCHAR(50) NOT NULL, -- e.g. "261238", "EX261926"
  `job_order_no` VARCHAR(50) NOT NULL UNIQUE,
  `date` VARCHAR(30) NOT NULL,
  `client_id` VARCHAR(50) DEFAULT NULL,
  `client_name` VARCHAR(150) NOT NULL,
  `brand` VARCHAR(150) NOT NULL,
  `job_type` VARCHAR(80) NOT NULL DEFAULT 'Twist Bag',
  `printed_or_plain` ENUM('Printed', 'Plain') NOT NULL DEFAULT 'Printed',
  `delivery_type` ENUM('Direct', 'Scheduled', 'Export') NOT NULL DEFAULT 'Scheduled',
  `delivery_date` DATE DEFAULT NULL,
  `expected_delivery` DATE DEFAULT NULL,
  `deadline` DATE DEFAULT NULL,
  `sales_person` VARCHAR(100) NOT NULL DEFAULT 'Mohamed Ayman',
  `prepared_by` VARCHAR(100) NOT NULL DEFAULT 'CS Team',
  
  -- Bag Specs & Calculated Dimensions
  `width` DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  `gast` DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  `length` DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  `sealing` DECIMAL(8,2) NOT NULL DEFAULT 2.00,
  `cylinder` VARCHAR(50) DEFAULT NULL, -- Auto formula: Length + Sealing
  `paper_width` VARCHAR(50) DEFAULT NULL, -- Auto formula: (2*W) + (2*G) + 2
  `bag_description` VARCHAR(255) DEFAULT NULL,
  
  -- Paper & Handle Specs
  `paper_type` VARCHAR(100) DEFAULT 'White Kraft',
  `gmm2` INT DEFAULT 80,
  `paper_color` ENUM('White', 'Brown', 'Wtk') NOT NULL DEFAULT 'White',
  `paper_brand` VARCHAR(100) DEFAULT 'Billerud',
  `hand_type` VARCHAR(50) DEFAULT 'Twist',
  `hand_color` VARCHAR(50) DEFAULT 'White',
  `patch_color` VARCHAR(50) DEFAULT 'White',
  
  -- Print Specs
  `number_of_colors` INT DEFAULT 2,
  `pantones` JSON DEFAULT NULL,
  `printing_coverage` DECIMAL(5,2) DEFAULT NULL,
  `print_status` ENUM('In House', 'OUT', 'Pending') NOT NULL DEFAULT 'In House',
  `is_external_printing` TINYINT(1) NOT NULL DEFAULT 0,
  
  -- Mandatory Carton Dimensions (Separated per Planning Requirements)
  `packaging_type` VARCHAR(80) DEFAULT 'Carton Box',
  `bags_per_pack` INT DEFAULT 50,
  `carton_width` DECIMAL(8,2) NOT NULL, -- Mandatory
  `carton_length` DECIMAL(8,2) NOT NULL, -- Mandatory
  `carton_height` DECIMAL(8,2) NOT NULL, -- Mandatory
  `carton_tolerance` DECIMAL(4,2) DEFAULT 1.50, -- Coordinated with Eng. Asmaa (±1.5 cm)
  `carton_dimension` VARCHAR(100) DEFAULT NULL,
  `pallet_dimension` VARCHAR(100) DEFAULT '120x100 cm',
  
  -- Quantities & Weights
  `bags_quantity` INT NOT NULL DEFAULT 0,
  `order_qty` INT NOT NULL DEFAULT 0,
  `produced_qty` INT NOT NULL DEFAULT 0,
  `remaining_qty` INT NOT NULL DEFAULT 0,
  `total_weight_ton` DECIMAL(10,3) DEFAULT 0.000,
  `cbm` DECIMAL(10,3) DEFAULT 0.000,
  
  -- Approval Statuses (CS Revision, Artwork, MRP)
  `cs_revised` TINYINT(1) NOT NULL DEFAULT 0,
  `revised_by` VARCHAR(100) DEFAULT NULL,
  `artwork` TINYINT(1) NOT NULL DEFAULT 0,
  `mrp` TINYINT(1) NOT NULL DEFAULT 0,
  `design_status` VARCHAR(80) DEFAULT 'New Awaiting',
  
  -- Production Status
  `status` VARCHAR(50) NOT NULL DEFAULT 'Waiting Materials',
  `production_status` ENUM('Not Started', 'In Progress', 'Completed', 'Over Production') NOT NULL DEFAULT 'Not Started',
  `phase` ENUM('Waiting', 'Printing', 'Converting', 'Completed') NOT NULL DEFAULT 'Waiting',
  `machine` VARCHAR(50) DEFAULT NULL,
  `comment` TEXT DEFAULT NULL,
  
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_orders_client` (`client_name`),
  INDEX `idx_orders_status` (`status`),
  INDEX `idx_orders_phase` (`phase`),
  INDEX `idx_orders_delivery` (`delivery_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------------------
-- 4. Table: planning_jobs (Shopfloor Schedule & Machine Allocation)
-- --------------------------------------------------------------------
DROP TABLE IF EXISTS `planning_jobs`;
CREATE TABLE `planning_jobs` (
  `id` VARCHAR(50) NOT NULL, -- e.g. "EX261938"
  `order_id` VARCHAR(50) DEFAULT NULL,
  `po_number` VARCHAR(50) DEFAULT NULL,
  `customer` VARCHAR(150) NOT NULL,
  `bag_description` VARCHAR(255) NOT NULL,
  `qty_bags` INT NOT NULL DEFAULT 0,
  `on_hand` INT NOT NULL DEFAULT 0,
  `produced_qty` INT NOT NULL DEFAULT 0,
  `scrap_qty` INT NOT NULL DEFAULT 0,
  `progress_percent` INT NOT NULL DEFAULT 0,
  `job_order_date` VARCHAR(30) NOT NULL,
  `delivery_type` ENUM('Direct', 'Scheduled', 'Export') NOT NULL DEFAULT 'Scheduled',
  `delivery_date` DATE NOT NULL,
  `deadline` DATE NOT NULL,
  `cylinder` VARCHAR(50) NOT NULL,
  `bag_type` VARCHAR(50) NOT NULL DEFAULT 'Bag',
  `hand_color` VARCHAR(50) DEFAULT 'White',
  
  -- Machine Assignments (Printing, Converting, Slitting)
  `machine` VARCHAR(50) DEFAULT NULL, -- Printing Line
  `converting_machine` VARCHAR(50) DEFAULT NULL, -- e.g. Twist 1, Flat 2, SOS 1
  `slitting_machine` VARCHAR(50) DEFAULT NULL, -- e.g. Slitter 1, Rewinder 1
  
  -- Requirement 1 & 5: Status Control
  `status` ENUM('Unscheduled', 'Printing', 'Converting', 'Completed') NOT NULL DEFAULT 'Unscheduled',
  `production_status` ENUM('Not Started', 'In Progress', 'Completed', 'Over Production') NOT NULL DEFAULT 'Not Started',
  `print_status` ENUM('In House', 'OUT', 'Pending') NOT NULL DEFAULT 'In House',
  `is_external_printing` TINYINT(1) NOT NULL DEFAULT 0,
  
  -- Requirement 4: Carton Specs & Stock Balances
  `carton_width` DECIMAL(8,2) NOT NULL,
  `carton_length` DECIMAL(8,2) NOT NULL,
  `carton_height` DECIMAL(8,2) NOT NULL,
  `carton_tolerance` DECIMAL(4,2) DEFAULT 1.50,
  `cartons_needed` INT NOT NULL DEFAULT 0,
  `cartons_reserved` INT NOT NULL DEFAULT 0,
  `carton_stock_available` INT NOT NULL DEFAULT 0,
  
  -- Requirement 1: Material Reservation & Warehouse Stock
  `paper_stock_available` INT NOT NULL DEFAULT 0,
  `paper_stock_reserved` INT NOT NULL DEFAULT 0,
  `material_reservation_status` ENUM('Reserved', 'Partial', 'Not Reserved') NOT NULL DEFAULT 'Not Reserved',
  `mrp_paper_ready` TINYINT(1) NOT NULL DEFAULT 0,
  `mrp_carton_ready` TINYINT(1) NOT NULL DEFAULT 0,
  
  -- Requirement 5: High Risk Flag (Delivery ≤ 4 days)
  `is_high_risk` TINYINT(1) NOT NULL DEFAULT 0,
  `risk_reason` VARCHAR(255) DEFAULT NULL,
  `days_remaining` INT DEFAULT NULL,
  
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_planning_machine` (`machine`),
  INDEX `idx_planning_conv_machine` (`converting_machine`),
  INDEX `idx_planning_status` (`status`),
  INDEX `idx_planning_high_risk` (`is_high_risk`),
  INDEX `idx_planning_deadline` (`deadline`),
  CONSTRAINT `fk_planning_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------------------
-- 5. Table: warehouse_stock (Paper Reels, Cartons, Handles, Inks)
-- --------------------------------------------------------------------
DROP TABLE IF EXISTS `warehouse_stock`;
CREATE TABLE `warehouse_stock` (
  `id` VARCHAR(50) NOT NULL,
  `category` ENUM('Paper Reels', 'Cartons', 'Handles', 'Inks') NOT NULL,
  `item_code` VARCHAR(100) NOT NULL UNIQUE,
  `description` VARCHAR(255) NOT NULL,
  `width` DECIMAL(8,2) DEFAULT NULL,
  `length` DECIMAL(8,2) DEFAULT NULL,
  `height` DECIMAL(8,2) DEFAULT NULL,
  `gsm` INT DEFAULT NULL,
  `color` VARCHAR(50) DEFAULT NULL,
  `total_stock` INT NOT NULL DEFAULT 0,
  `reserved_stock` INT NOT NULL DEFAULT 0,
  `available_stock` INT GENERATED ALWAYS AS (`total_stock` - `reserved_stock`) STORED,
  `unit` VARCHAR(20) NOT NULL DEFAULT 'Units',
  `reorder_level` INT NOT NULL DEFAULT 100,
  `location` VARCHAR(100) DEFAULT 'Warehouse A',
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_stock_category` (`category`),
  INDEX `idx_stock_item_code` (`item_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------------------
-- 6. Table: production_shift_logs (Shift Productivity Tracking)
-- --------------------------------------------------------------------
DROP TABLE IF EXISTS `production_shift_logs`;
CREATE TABLE `production_shift_logs` (
  `id` VARCHAR(50) NOT NULL,
  `job_id` VARCHAR(50) NOT NULL,
  `date` DATE NOT NULL,
  `shift` ENUM('Shift A', 'Shift B', 'Shift C') NOT NULL,
  `operator` VARCHAR(100) NOT NULL,
  `quantity` INT NOT NULL DEFAULT 0,
  `scrap` INT NOT NULL DEFAULT 0,
  `machine` VARCHAR(50) NOT NULL,
  `notes` VARCHAR(255) DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_shift_job` (`job_id`),
  INDEX `idx_shift_date` (`date`),
  CONSTRAINT `fk_shift_job` FOREIGN KEY (`job_id`) REFERENCES `planning_jobs` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------------------
-- 7. Table: cs_complaints (Customer Service Tickets & Inquiries)
-- --------------------------------------------------------------------
DROP TABLE IF EXISTS `cs_complaints`;
CREATE TABLE `cs_complaints` (
  `id` VARCHAR(50) NOT NULL,
  `ticket_number` VARCHAR(50) NOT NULL UNIQUE,
  `order_id` VARCHAR(50) DEFAULT NULL,
  `client_name` VARCHAR(150) NOT NULL,
  `contact_phone` VARCHAR(50) DEFAULT NULL,
  `category` VARCHAR(100) NOT NULL,
  `severity` ENUM('Low', 'Medium', 'High', 'Critical') NOT NULL DEFAULT 'Medium',
  `description` TEXT NOT NULL,
  `status` ENUM('New', 'Under Review', 'Action Taken', 'Resolved') NOT NULL DEFAULT 'New',
  `assigned_to` VARCHAR(100) DEFAULT 'Mohamed Ayman',
  `reported_date` DATE NOT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_complaints_ticket` (`ticket_number`),
  INDEX `idx_complaints_order` (`order_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------------------
-- 8. Table: container_loading_plans (3D Container Optimizer Plans)
-- --------------------------------------------------------------------
DROP TABLE IF EXISTS `container_loading_plans`;
CREATE TABLE `container_loading_plans` (
  `id` VARCHAR(50) NOT NULL,
  `plan_code` VARCHAR(100) NOT NULL UNIQUE,
  `container_type` ENUM('20ft Standard', '40ft Standard', '40ft High Cube', '53ft Trailer') NOT NULL,
  `total_boxes` INT NOT NULL DEFAULT 0,
  `total_weight_kg` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `space_utilization_percent` DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  `cog_axle_status` VARCHAR(50) DEFAULT 'Balanced',
  `items_manifest` JSON NOT NULL,
  `created_by` VARCHAR(100) DEFAULT 'Logistics Team',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;

-- ====================================================================
-- Initial Seed Data: Warehouse Balances (Paper Reels, Cartons, Handles)
-- ====================================================================
INSERT INTO `warehouse_stock` (`id`, `category`, `item_code`, `description`, `width`, `length`, `height`, `gsm`, `color`, `total_stock`, `reserved_stock`, `unit`, `location`) VALUES
('stk-01', 'Paper Reels', 'R-W-80-72', 'White Kraft 80 GSM (Width 72cm) Billerud', 72.00, 0.00, 0.00, 80, 'White', 48, 12, 'Reels', 'Aisle 1 - Bay 4'),
('stk-02', 'Paper Reels', 'R-W-80-66', 'White Kraft 80 GSM (Width 66cm) Billerud', 66.00, 0.00, 0.00, 80, 'White', 34, 18, 'Reels', 'Aisle 1 - Bay 5'),
('stk-03', 'Paper Reels', 'R-B-90-84', 'Brown Kraft 90 GSM (Width 84cm) Mondi', 84.00, 0.00, 0.00, 90, 'Brown', 62, 10, 'Reels', 'Aisle 2 - Bay 1'),
('stk-04', 'Paper Reels', 'R-B-70-54', 'Brown Kraft 70 GSM (Width 54cm) Billerud', 54.00, 0.00, 0.00, 70, 'Brown', 8, 8, 'Reels', 'Aisle 2 - Bay 3'),
('stk-05', 'Cartons', 'CTN-504035', 'Standard Export Corrugated Box 50x40x35 cm', 40.00, 50.00, 35.00, NULL, 'Kraft', 4500, 1200, 'Boxes', 'Carton Zone B'),
('stk-06', 'Cartons', 'CTN-483832', 'Standard Local Corrugated Box 48x38x32 cm', 38.00, 48.00, 32.00, NULL, 'Kraft', 2800, 950, 'Boxes', 'Carton Zone B'),
('stk-07', 'Cartons', 'CTN-604040', 'Jumbo Delivery Corrugated Box 60x40x40 cm', 40.00, 60.00, 40.00, NULL, 'Kraft', 160, 160, 'Boxes', 'Carton Zone C'),
('stk-08', 'Handles', 'HND-TW-WHT', 'Twist Handle Paper Cord - Bleached White', NULL, NULL, NULL, NULL, 'White', 120000, 45000, 'Meters', 'Racks D-2'),
('stk-09', 'Handles', 'HND-TW-BRN', 'Twist Handle Paper Cord - Natural Brown', NULL, NULL, NULL, NULL, 'Brown', 85000, 20000, 'Meters', 'Racks D-3'),
('stk-10', 'Handles', 'HND-FL-WHT', 'Flat Handle Paper Ribbon - Bleached White', NULL, NULL, NULL, NULL, 'White', 60000, 15000, 'Meters', 'Racks D-4');
