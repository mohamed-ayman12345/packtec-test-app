<?php
/**
 * PACKTEC ERP — API Handlers: Complete QMS (/api/quality, /api/inspections, /api/ncr, /api/capa, /api/quality-releases)
 */

declare(strict_types=1);

namespace PackTec\Api\Handlers;

use PackTec\Config\Database;
use PackTec\Helpers\AuditLogger;
use PackTec\Helpers\Auth;
use PackTec\Helpers\Response;
use PackTec\Helpers\Validator;
use PackTec\Services\QualityService;
use PDO;

function handleQualityRoute(string $resource, string $method, ?string $id, ?string $action): void {
    $pdo = Database::getConnection();

    switch ($resource) {
        case 'quality':
            if ($method === 'GET') {
                Auth::requireQualityPermission('view_quality');
                if ($id === 'dashboard' || $id === 'analytics' || $id === null) {
                    Response::json(QualityService::getDashboardAnalytics($pdo, $_GET), 200, 'Real Quality Analytics retrieved');
                }
                if ($id === 'standards') {
                    Response::json($pdo->query('SELECT * FROM `quality_standards` ORDER BY `stage`, `name`')->fetchAll(), 200, 'Quality standards retrieved');
                }
                if ($id === 'plans') {
                    Response::json($pdo->query('SELECT * FROM `inspection_plans` ORDER BY `stage`, `name`')->fetchAll(), 200, 'Inspection plans retrieved');
                }
                if ($id === 'defects') {
                    Response::json($pdo->query('SELECT * FROM `defect_categories` ORDER BY `defect_code`')->fetchAll(), 200, 'Defect categories retrieved');
                }
                if ($id === 'holds') {
                    Response::json($pdo->query('SELECT * FROM `quality_holds` ORDER BY `placed_at` DESC')->fetchAll(), 200, 'Quality holds retrieved');
                }
                if ($id === 'rework') {
                    Response::json($pdo->query('SELECT * FROM `quality_rework_orders` ORDER BY `created_at` DESC')->fetchAll(), 200, 'Rework orders retrieved');
                }
                if ($id === 'certificates') {
                    Response::json($pdo->query('SELECT * FROM `quality_certificates` ORDER BY `issued_at` DESC')->fetchAll(), 200, 'CoA certificates retrieved');
                }
                if ($id === 'supplier-ratings') {
                    Response::json($pdo->query('SELECT * FROM `supplier_quality_ratings` ORDER BY `calculated_at` DESC')->fetchAll(), 200, 'Supplier ratings retrieved');
                }
                if ($id === 'complaints') {
                    Response::json($pdo->query('SELECT * FROM `customer_quality_complaints` ORDER BY `created_at` DESC')->fetchAll(), 200, 'Customer quality complaints retrieved');
                }
                if ($id === 'preprod-check' && !empty($_GET['job_order_number'])) {
                    Response::json(QualityService::validatePreProductionReadiness($pdo, (string)$_GET['job_order_number']), 200, 'Pre-production readiness evaluated');
                }
                if ($id === 'aql-calc') {
                    $lot = max(1, (int)($_GET['lot_size'] ?? 1000));
                    $lvl = (string)($_GET['level'] ?? 'II');
                    Response::json(QualityService::computeAqlPlan($lot, $lvl, (float)($_GET['aql_critical'] ?? 0), (float)($_GET['aql_major'] ?? 1.5), (float)($_GET['aql_minor'] ?? 2.5)), 200, 'AQL sampling plan calculated');
                }
            }

            if ($method === 'POST') {
                $data = Response::getJsonInput();
                if ($id === 'standards') {
                    $actor = Auth::requireQualityPermission('manage_quality_settings');
                    $sid = 'qs_' . bin2hex(random_bytes(8));
                    $pdo->prepare('INSERT INTO `quality_standards` (`id`, `standard_code`, `name`, `stage`, `aql_code`, `inspection_level`, `parameters_json`, `created_by`) VALUES (:id, :code, :name, :st, :aql, :lvl, :pjson, :actor)')
                        ->execute([
                            'id' => $sid, 'code' => Validator::requireString($data, 'standard_code', 64), 'name' => Validator::requireString($data, 'name', 200),
                            'st' => Validator::enum($data['stage'] ?? 'CONVERTING', ['IQC', 'PRE_PRODUCTION', 'PRINTING', 'SLITTING', 'CONVERTING', 'IN_PROCESS', 'FQC'], 'stage'),
                            'aql' => (string)($data['aql_code'] ?? '1.5'), 'lvl' => (string)($data['inspection_level'] ?? 'II'),
                            'pjson' => json_encode($data['parameters'] ?? []), 'actor' => (string)$actor['name'],
                        ]);
                    Response::json(['id' => $sid], 201, 'Quality standard saved');
                }
                if ($id === 'defects') {
                    $actor = Auth::requireQualityPermission('manage_quality_settings');
                    $did = 'def_' . bin2hex(random_bytes(8));
                    $pdo->prepare('INSERT INTO `defect_categories` (`id`, `defect_code`, `name`, `name_ar`, `category`, `default_severity`, `applicable_stage`) VALUES (:id, :code, :name, :nar, :cat, :sev, :st)')
                        ->execute([
                            'id' => $did, 'code' => Validator::requireString($data, 'defect_code', 64), 'name' => Validator::requireString($data, 'name', 180),
                            'nar' => $data['name_ar'] ?? null, 'cat' => (string)($data['category'] ?? 'General'),
                            'sev' => Validator::enum($data['default_severity'] ?? 'Major', ['Minor', 'Major', 'Critical'], 'default_severity'),
                            'st' => (string)($data['applicable_stage'] ?? 'ALL'),
                        ]);
                    Response::json(['id' => $did], 201, 'Defect category registered');
                }
                if ($id === 'holds') {
                    $actor = Auth::requireQualityPermission('place_quality_hold');
                    $res = Database::transactional(static fn(PDO $tx) => QualityService::placeHold($tx, $data, $actor));
                    Response::json($res, 201, 'Quality hold placed and stock quarantined');
                }
                if ($id === 'disposition') {
                    $actor = Auth::requireQualityPermission('release_quality_hold');
                    $res = Database::transactional(static fn(PDO $tx) => QualityService::applyDisposition($tx, $data, $actor));
                    Response::json($res, 200, 'Quality disposition executed');
                }
                if ($id === 'complaints') {
                    $actor = Auth::requireQualityPermission('manage_customer_complaints');
                    $cid = 'cqc_' . bin2hex(random_bytes(8));
                    $cnum = 'QC-CMP-' . gmdate('ymd') . '-' . strtoupper(substr($cid, 4, 4));
                    $pdo->prepare('INSERT INTO `customer_quality_complaints` (`id`, `complaint_number`, `job_order_number`, `customer_name`, `defect_code`, `severity`, `affected_qty`, `description`, `registered_by`) VALUES (:id, :num, :jon, :cname, :dcode, :sev, :qty, :desc, :actor)')
                        ->execute([
                            'id' => $cid, 'num' => $cnum, 'jon' => $data['job_order_number'] ?? null,
                            'cname' => Validator::requireString($data, 'customer_name', 200), 'dcode' => $data['defect_code'] ?? null,
                            'sev' => Validator::enum($data['severity'] ?? 'Major', ['Minor', 'Major', 'Critical'], 'severity'),
                            'qty' => Validator::nonNegativeNumber($data['affected_qty'] ?? 0, 'affected_qty'),
                            'desc' => Validator::requireString($data, 'description', 4000), 'actor' => (string)$actor['name'],
                        ]);
                    AuditLogger::record($pdo, $actor, 'QC', 'CREATE_COMPLAINT', 'customer_quality_complaints', $cid, $data['job_order_number'] ?? null);
                    Response::json(['id' => $cid, 'complaint_number' => $cnum], 201, 'Customer quality complaint registered');
                }
            }
            Response::error('Unsupported /api/quality route.', 404);
            break;

        case 'inspections':
            if ($method === 'GET') {
                Auth::requireQualityPermission('view_quality');
                if ($id) {
                    $stmt = $pdo->prepare('SELECT * FROM `quality_inspections` WHERE `id` = :id OR `inspection_number` = :num LIMIT 1');
                    $stmt->execute(['id' => $id, 'num' => $id]);
                    $insp = $stmt->fetch();
                    if (!$insp) Response::error('Inspection not found.', 404);
                    $resStmt = $pdo->prepare('SELECT * FROM `inspection_results` WHERE `inspection_id` = :id ORDER BY `recorded_at` ASC');
                    $resStmt->execute(['id' => $insp['id']]);
                    $insp['results'] = $resStmt->fetchAll();
                    Response::json($insp, 200, 'Inspection details retrieved');
                }
                $stage = trim($_GET['stage'] ?? '');
                $jon = trim($_GET['job_order_number'] ?? '');
                $sql = 'SELECT * FROM `quality_inspections` WHERE 1=1';
                $params = [];
                if ($stage !== '' && $stage !== 'ALL') { $sql .= ' AND `stage` = :st'; $params['st'] = $stage; }
                if ($jon !== '') { $sql .= ' AND `job_order_number` = :jon'; $params['jon'] = $jon; }
                $sql .= ' ORDER BY `inspected_at` DESC LIMIT 250';
                $stmt = $pdo->prepare($sql);
                $stmt->execute($params);
                Response::json($stmt->fetchAll(), 200, 'Quality inspections retrieved');
            }
            if ($method === 'POST') {
                $actor = Auth::requireQualityPermission('create_inspection');
                $data = Response::getJsonInput();
                $res = Database::transactional(static fn(PDO $tx) => QualityService::createInspection($tx, $data, $actor));
                Response::json($res, 201, 'Quality inspection recorded');
            }
            if (($method === 'PUT' || $method === 'PATCH') && $id) {
                $actor = Auth::requireQualityPermission('approve_inspection');
                $data = Response::getJsonInput();
                $res = Database::transactional(static function (PDO $tx) use ($id, $data, $actor): array {
                    $stmt = $tx->prepare('SELECT * FROM `quality_inspections` WHERE `id` = :id FOR UPDATE');
                    $stmt->execute(['id' => $id]);
                    $insp = $stmt->fetch();
                    if (!$insp) Response::error('Inspection not found.', 404);
                    $nextStatus = (string)($data['status'] ?? $insp['status']);
                    Validator::assertInspectionTransition((string)$insp['status'], $nextStatus);
                    $nextOutcome = (string)($data['outcome'] ?? $insp['outcome']);
                    $tx->prepare('UPDATE `quality_inspections` SET `status` = :st, `outcome` = :out, `reviewed_by` = :rby, `closed_at` = IF(:st2 = "Closed", NOW(), `closed_at`), `notes` = COALESCE(:notes, `notes`) WHERE `id` = :id')
                        ->execute(['st' => $nextStatus, 'out' => $nextOutcome, 'rby' => (string)$actor['name'], 'st2' => $nextStatus, 'notes' => $data['notes'] ?? null, 'id' => $id]);
                    AuditLogger::record($tx, $actor, 'QC', 'UPDATE_INSPECTION', 'quality_inspections', $id, $insp['job_order_number'] ?? null, ['status' => $insp['status']], ['status' => $nextStatus, 'outcome' => $nextOutcome]);
                    return ['id' => $id, 'status' => $nextStatus, 'outcome' => $nextOutcome];
                });
                Response::json($res, 200, 'Inspection updated');
            }
            Response::error('Method not allowed on /api/inspections.', 405);
            break;

        case 'ncr':
            if ($method === 'GET') {
                Auth::requireQualityPermission('view_quality');
                $rows = $pdo->query('SELECT * FROM `quality_nonconformances` ORDER BY `created_at` DESC LIMIT 250')->fetchAll();
                Response::json($rows, 200, 'NCR records retrieved');
            }
            if ($method === 'POST') {
                $actor = Auth::requireQualityPermission('manage_ncr');
                $data = Response::getJsonInput();
                $res = Database::transactional(static fn(PDO $tx) => QualityService::createNcr($tx, $data, $actor));
                Response::json($res, 201, 'NCR created');
            }
            if (($method === 'PUT' || $method === 'PATCH') && $id) {
                $actor = Auth::requireQualityPermission('manage_ncr');
                $data = Response::getJsonInput();
                $res = Database::transactional(static fn(PDO $tx) => QualityService::transitionNcr($tx, $id, $data, $actor));
                Response::json($res, 200, 'NCR updated');
            }
            Response::error('Method not allowed on /api/ncr.', 405);
            break;

        case 'capa':
            if ($method === 'GET') {
                Auth::requireQualityPermission('view_quality');
                // Automatically flag overdue CAPAs on read without mutating closed items
                $pdo->exec('UPDATE `quality_capa` SET `status` = "Overdue" WHERE `status` IN ("Open", "In Progress") AND `due_date` < CURDATE()');
                $rows = $pdo->query('SELECT * FROM `quality_capa` ORDER BY `due_date` ASC')->fetchAll();
                Response::json($rows, 200, 'CAPA records retrieved');
            }
            if ($method === 'POST') {
                $actor = Auth::requireQualityPermission('manage_capa');
                $data = Response::getJsonInput();
                $cid = 'capa_' . bin2hex(random_bytes(8));
                $cnum = 'CAPA-' . gmdate('ymd') . '-' . strtoupper(substr($cid, 5, 5));
                $pdo->prepare(
                    'INSERT INTO `quality_capa` (`id`, `capa_number`, `ncr_id`, `job_order_number`, `problem_description`, `containment_action`, `root_cause`, `five_whys_json`, `fishbone_json`, `corrective_action`, `preventive_action`, `owner_name`, `due_date`, `status`)
                     VALUES (:id, :num, :ncr, :jon, :prob, :cont, :rc, :whys, :fish, :corr, :prev, :own, :due, "Open")'
                )->execute([
                    'id' => $cid, 'num' => $cnum, 'ncr' => $data['ncr_id'] ?? null, 'jon' => $data['job_order_number'] ?? null,
                    'prob' => Validator::requireString($data, 'problem_description', 4000),
                    'cont' => $data['containment_action'] ?? null, 'rc' => $data['root_cause'] ?? null,
                    'whys' => json_encode($data['five_whys'] ?? []), 'fish' => json_encode($data['fishbone'] ?? []),
                    'corr' => $data['corrective_action'] ?? null, 'prev' => $data['preventive_action'] ?? null,
                    'own' => Validator::requireString($data, 'owner_name', 120),
                    'due' => Validator::requireString($data, 'due_date', 20),
                ]);
                AuditLogger::record($pdo, $actor, 'QC', 'CREATE_CAPA', 'quality_capa', $cid, $data['job_order_number'] ?? null);
                Response::json(['id' => $cid, 'capa_number' => $cnum, 'status' => 'Open'], 201, 'CAPA created');
            }
            if (($method === 'PUT' || $method === 'PATCH') && $id) {
                $actor = Auth::requireQualityPermission('manage_capa');
                $data = Response::getJsonInput();
                $res = Database::transactional(static function (PDO $tx) use ($id, $data, $actor): array {
                    $stmt = $tx->prepare('SELECT * FROM `quality_capa` WHERE `id` = :id FOR UPDATE');
                    $stmt->execute(['id' => $id]);
                    $capa = $stmt->fetch();
                    if (!$capa) Response::error('CAPA not found.', 404);
                    $next = (string)($data['status'] ?? $capa['status']);
                    Validator::assertCapaTransition((string)$capa['status'], $next);
                    if ($next === 'Closed' && empty($data['effectiveness_verified']) && (int)$capa['effectiveness_verified'] !== 1) {
                        Response::error('Effectiveness verification is required before closing CAPA.', 422);
                    }
                    $tx->prepare('UPDATE `quality_capa` SET `status` = :st, `effectiveness_verified` = COALESCE(:ev, `effectiveness_verified`), `effectiveness_notes` = COALESCE(:en, `effectiveness_notes`), `approved_by` = IF(:st2 = "Closed", :aby, `approved_by`), `closed_at` = IF(:st3 = "Closed", NOW(), `closed_at`) WHERE `id` = :id')
                        ->execute([
                            'st' => $next, 'ev' => isset($data['effectiveness_verified']) ? ($data['effectiveness_verified'] ? 1 : 0) : null,
                            'en' => $data['effectiveness_notes'] ?? null, 'st2' => $next, 'aby' => (string)$actor['name'], 'st3' => $next, 'id' => $id,
                        ]);
                    AuditLogger::record($tx, $actor, 'QC', 'UPDATE_CAPA', 'quality_capa', $id, $capa['job_order_number'] ?? null, ['status' => $capa['status']], ['status' => $next]);
                    return ['id' => $id, 'status' => $next];
                });
                Response::json($res, 200, 'CAPA updated');
            }
            Response::error('Method not allowed on /api/capa.', 405);
            break;

        case 'quality-releases':
            if ($method === 'GET') {
                Auth::requireQualityPermission('view_quality');
                $rows = $pdo->query('SELECT * FROM `quality_releases` ORDER BY `created_at` DESC LIMIT 200')->fetchAll();
                Response::json($rows, 200, 'Quality releases retrieved');
            }
            if ($method === 'POST') {
                $actor = Auth::requireQualityPermission('approve_quality_release');
                $data = Response::getJsonInput();
                $res = Database::transactional(static fn(PDO $tx) => QualityService::createQualityRelease($tx, $data, $actor));
                Response::json($res, 201, 'Quality release created');
            }
            if (($method === 'PUT' || $method === 'PATCH') && $id) {
                $actor = Auth::requireQualityPermission('approve_quality_release');
                $data = Response::getJsonInput();
                $res = Database::transactional(static function (PDO $tx) use ($id, $data, $actor): array {
                    $stmt = $tx->prepare('SELECT * FROM `quality_releases` WHERE `id` = :id FOR UPDATE');
                    $stmt->execute(['id' => $id]);
                    $rel = $stmt->fetch();
                    if (!$rel) Response::error('Quality Release not found.', 404);
                    $next = (string)($data['status'] ?? $rel['status']);
                    Validator::assertQualityReleaseTransition((string)$rel['status'], $next);
                    if ($next === 'Revoked' && trim((string)($data['revoke_reason'] ?? '')) === '') {
                        Response::error('revoke_reason is required when revoking a Quality Release.', 422);
                    }
                    $tx->prepare('UPDATE `quality_releases` SET `status` = :st, `revoked_by` = IF(:st2 = "Revoked", :rby, `revoked_by`), `revoke_reason` = COALESCE(:rr, `revoke_reason`) WHERE `id` = :id')
                        ->execute(['st' => $next, 'st2' => $next, 'rby' => (string)$actor['name'], 'rr' => $data['revoke_reason'] ?? null, 'id' => $id]);
                    if ($next === 'Revoked') {
                        $tx->prepare('UPDATE `job_orders` SET `quality_released` = 0 WHERE `job_order_number` = :jon')->execute(['jon' => $rel['job_order_number']]);
                    }
                    AuditLogger::record($tx, $actor, 'QC', 'UPDATE_QUALITY_RELEASE', 'quality_releases', $id, $rel['job_order_number'], ['status' => $rel['status']], ['status' => $next], $data['revoke_reason'] ?? null);
                    return ['id' => $id, 'status' => $next];
                });
                Response::json($res, 200, 'Quality release updated');
            }
            Response::error('Method not allowed on /api/quality-releases.', 405);
            break;
    }
}
