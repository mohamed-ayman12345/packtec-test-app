<?php
/**
 * PACKTEC ERP — CLI Database Migration & Integrity Runner
 * Usage:
 *   php database/migrate.php status
 *   php database/migrate.php up
 *   php database/migrate.php verify
 */

declare(strict_types=1);

require_once __DIR__ . '/../backend/config/database.php';

use PackTec\Config\Database;

if (php_sapi_name() !== 'cli') {
    http_response_code(403);
    echo "CLI only.\n";
    exit(1);
}

$command = $argv[1] ?? 'status';
$pdo = Database::getConnection();

$pdo->exec(
    'CREATE TABLE IF NOT EXISTS `schema_migrations` (
        `version` VARCHAR(80) NOT NULL,
        `checksum` CHAR(64) DEFAULT NULL,
        `batch` INT NOT NULL DEFAULT 1,
        `applied_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (`version`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
);

$files = glob(__DIR__ . '/migrations/*.sql') ?: [];
$migrationFiles = array_values(array_filter(
    $files,
    static fn(string $p): bool => !str_ends_with($p, '_rollback.sql')
));
sort($migrationFiles);

$appliedRows = $pdo->query('SELECT `version`, `checksum`, `applied_at` FROM `schema_migrations`')->fetchAll();
$appliedMap = [];
foreach ($appliedRows as $row) {
    $appliedMap[$row['version']] = $row;
}

if ($command === 'status') {
    echo "PACKTEC ERP Migration Status:\n";
    foreach ($migrationFiles as $file) {
        $ver = basename($file, '.sql');
        $state = isset($appliedMap[$ver]) ? "APPLIED ({$appliedMap[$ver]['applied_at']})" : 'PENDING';
        echo "  [{$state}] {$ver}\n";
    }
    exit(0);
}

if ($command === 'verify') {
    $issues = [];
    $dupJobs = $pdo->query('SELECT `job_order_number`, COUNT(*) AS c FROM `orders` GROUP BY `job_order_number` HAVING c > 1')->fetchAll();
    if (!empty($dupJobs)) {
        $issues[] = 'Duplicate job_order_number rows found in orders: ' . count($dupJobs);
    }
    $orphanPlan = $pdo->query('SELECT COUNT(*) AS c FROM `planning_jobs` WHERE `order_id` IS NOT NULL AND `order_id` NOT IN (SELECT `id` FROM `orders`)')->fetch();
    if ((int)($orphanPlan['c'] ?? 0) > 0) {
        $issues[] = 'Orphan planning_jobs references found: ' . $orphanPlan['c'];
    }
    echo empty($issues) ? "Integrity verification PASSED.\n" : "Integrity issues:\n - " . implode("\n - ", $issues) . "\n";
    exit(empty($issues) ? 0 : 2);
}

if ($command === 'up') {
    foreach ($migrationFiles as $file) {
        $ver = basename($file, '.sql');
        if (isset($appliedMap[$ver])) {
            continue;
        }
        $sql = file_get_contents($file);
        if ($sql === false) {
            fwrite(STDERR, "Failed to read {$file}\n");
            exit(1);
        }
        $checksum = hash('sha256', $sql);
        echo "Applying {$ver}...\n";
        // Split cleanly if no DELIMITER blocks; warn for DELIMITER files to pipe via mysql CLI
        if (str_contains($sql, 'DELIMITER')) {
            fwrite(STDERR, "Notice: {$ver} contains DELIMITER stored procedures. Run via mysql CLI: mysql -u... packtec_erp < {$file}\n");
            continue;
        }
        $pdo->exec($sql);
        $stmt = $pdo->prepare('INSERT IGNORE INTO `schema_migrations` (`version`, `checksum`) VALUES (:v, :c)');
        $stmt->execute(['v' => $ver, 'c' => $checksum]);
        echo "Applied {$ver}.\n";
    }
    exit(0);
}

echo "Unknown command: {$command}\n";
exit(1);
