<?php
/**
 * PACKTEC ERP — Centralized Authentication & RBAC Enforcement
 * Verifies:
 *   1. Firebase Authentication RS256 ID Tokens via Google X.509 Public Certificates
 *   2. Server-signed HS256 JWTs (PACKTEC_API_SECRET / JWT_SECRET)
 * Resolves live user permissions from MySQL `users` table (never trusts client role headers).
 */

declare(strict_types=1);

namespace PackTec\Helpers;

use PackTec\Config\Database;
use PDO;

class Auth {
    private const FIREBASE_CERTS_URL = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
    private const DEFAULT_FIREBASE_PROJECT_ID = 'gen-lang-client-0754912513';
    private const BOOTSTRAP_ADMIN_EMAIL = 'mohamed.ayman@packtec-eg.com';

    public static function requireAuth(): array {
        $header = $_SERVER['HTTP_AUTHORIZATION']
            ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION']
            ?? '';

        if (!preg_match('/^Bearer\s+(.+)$/i', trim($header), $matches)) {
            Response::error('Authentication required: Missing Bearer token.', 401);
        }

        $token = trim($matches[1]);
        $parts = explode('.', $token);
        if (count($parts) !== 3) {
            Response::error('Invalid authentication token format.', 401);
        }

        [$rawHeader, $rawPayload, $rawSig] = $parts;
        $headerJson = json_decode(self::base64UrlDecode($rawHeader), true);
        $claims = json_decode(self::base64UrlDecode($rawPayload), true);

        if (!is_array($headerJson) || !is_array($claims)) {
            Response::error('Malformed authentication token.', 401);
        }

        $alg = (string)($headerJson['alg'] ?? '');
        $actor = null;

        if ($alg === 'RS256') {
            $actor = self::verifyFirebaseIdToken($rawHeader, $rawPayload, $rawSig, $headerJson, $claims);
        } elseif ($alg === 'HS256') {
            $actor = self::verifyHs256Jwt($rawHeader, $rawPayload, $rawSig, $claims);
        } else {
            Response::error('Unsupported token signing algorithm.', 401);
        }

        return self::hydrateDbPermissions($actor);
    }

    private static function verifyFirebaseIdToken(
        string $rawHeader,
        string $rawPayload,
        string $rawSig,
        array $headerJson,
        array $claims
    ): array {
        $projectId = getenv('FIREBASE_PROJECT_ID') ?: self::DEFAULT_FIREBASE_PROJECT_ID;
        $kid = (string)($headerJson['kid'] ?? '');
        if ($kid === '') {
            Response::error('Firebase ID token missing key identifier (kid).', 401);
        }

        $certs = self::fetchFirebaseCerts();
        if (!isset($certs[$kid])) {
            $certs = self::fetchFirebaseCerts(true);
        }
        if (!isset($certs[$kid])) {
            Response::error('Firebase signing certificate not found for token.', 401);
        }

        $pubKey = openssl_pkey_get_public($certs[$kid]);
        if ($pubKey === false) {
            Response::error('Invalid Firebase public certificate.', 401);
        }

        $sigBin = self::base64UrlDecode($rawSig);
        $verified = openssl_verify("{$rawHeader}.{$rawPayload}", $sigBin, $pubKey, OPENSSL_ALGO_SHA256);
        if ($verified !== 1) {
            Response::error('Invalid Firebase token signature.', 401);
        }

        $now = time();
        $exp = (int)($claims['exp'] ?? 0);
        $iat = (int)($claims['iat'] ?? 0);
        $sub = (string)($claims['sub'] ?? '');
        $aud = (string)($claims['aud'] ?? '');
        $iss = (string)($claims['iss'] ?? '');

        if ($exp <= $now || $iat > ($now + 300)) {
            Response::error('Firebase authentication token expired or invalid issue time.', 401);
        }
        if ($aud !== $projectId || $iss !== "https://securetoken.google.com/{$projectId}" || $sub === '') {
            Response::error('Firebase token audience or issuer mismatch.', 401);
        }

        $email = strtolower((string)($claims['email'] ?? ''));
        $provider = (string)($claims['firebase']['sign_in_provider'] ?? '');
        if ($provider === 'anonymous') {
            Response::error('Anonymous authentication is forbidden.', 401);
        }

        return [
            'uid'          => $sub,
            'email'        => $email,
            'name'         => (string)($claims['name'] ?? ($email ?: $sub)),
            'role'         => 'Viewer',
            'planningRole' => 'Viewer',
            'csRole'       => 'None (Planning Only)',
            'warehouseRole'=> 'None',
            'qualityRole'  => 'None',
            'qualityPerms' => [],
            'warehousePerms'=> [],
            'department'   => '',
            'authSource'   => 'firebase_rs256',
        ];
    }

    private static function verifyHs256Jwt(
        string $rawHeader,
        string $rawPayload,
        string $rawSig,
        array $claims
    ): array {
        $secret = getenv('PACKTEC_API_SECRET') ?: getenv('JWT_SECRET') ?: '';
        if ($secret === '') {
            Response::error('Server HS256 signing secret is not configured.', 503);
        }

        $expectedSig = self::base64UrlEncode(hash_hmac('sha256', "{$rawHeader}.{$rawPayload}", $secret, true));
        if (!hash_equals($expectedSig, $rawSig)) {
            Response::error('Invalid JWT signature.', 401);
        }

        if (isset($claims['exp']) && is_numeric($claims['exp']) && (int)$claims['exp'] < time()) {
            Response::error('Authentication token has expired.', 401);
        }

        return [
            'uid'          => (string)($claims['sub'] ?? $claims['uid'] ?? ''),
            'email'        => strtolower((string)($claims['email'] ?? '')),
            'name'         => (string)($claims['name'] ?? $claims['email'] ?? $claims['sub'] ?? 'User'),
            'role'         => (string)($claims['role'] ?? $claims['planningRole'] ?? 'Viewer'),
            'planningRole' => (string)($claims['planningRole'] ?? $claims['role'] ?? 'Viewer'),
            'csRole'       => (string)($claims['csRole'] ?? 'None (Planning Only)'),
            'warehouseRole'=> (string)($claims['warehouseRole'] ?? 'None'),
            'qualityRole'  => (string)($claims['qualityRole'] ?? 'None'),
            'qualityPerms' => is_array($claims['qualityPermissions'] ?? null) ? $claims['qualityPermissions'] : [],
            'warehousePerms'=> is_array($claims['warehousePermissions'] ?? null) ? $claims['warehousePermissions'] : [],
            'department'   => (string)($claims['department'] ?? ''),
            'authSource'   => 'hs256_jwt',
        ];
    }

    private static function hydrateDbPermissions(array $actor): array {
        try {
            $pdo = Database::getConnection();
            $stmt = $pdo->prepare(
                'SELECT * FROM `users`
                 WHERE (`firebase_uid` = :uid OR `id` = :uid2 OR (`email` <> "" AND LOWER(`email`) = LOWER(:email)))
                   AND `deleted_at` IS NULL
                 LIMIT 1'
            );
            $stmt->execute([
                'uid'   => $actor['uid'],
                'uid2'  => $actor['uid'],
                'email' => $actor['email'],
            ]);
            $row = $stmt->fetch(PDO::FETCH_ASSOC);

            if ($row) {
                if (($row['status'] ?? 'Active') !== 'Active' || (int)($row['is_active'] ?? 1) !== 1) {
                    Response::error('Account is inactive or suspended.', 403);
                }
                $actor['uid'] = (string)$row['id'];
                $actor['name'] = (string)($row['name'] ?: $actor['name']);
                $actor['role'] = (string)$row['role'];
                $actor['planningRole'] = (string)($row['planning_role'] ?? $row['role']);
                $actor['csRole'] = (string)($row['cs_role'] ?? 'None (Planning Only)');
                $actor['warehouseRole'] = (string)($row['warehouse_role'] ?? 'None');
                $actor['qualityRole'] = (string)($row['quality_role'] ?? 'None');
                $actor['department'] = (string)($row['department'] ?? '');
                $whPerms = json_decode((string)($row['warehouse_permissions_json'] ?? '[]'), true);
                $qPerms = json_decode((string)($row['quality_permissions_json'] ?? '[]'), true);
                if (is_array($whPerms)) {
                    $actor['warehousePerms'] = $whPerms;
                }
                if (is_array($qPerms)) {
                    $actor['qualityPerms'] = $qPerms;
                }
            }
        } catch (\Throwable $e) {
            error_log('hydrateDbPermissions note: ' . $e->getMessage());
        }

        if ($actor['email'] === self::BOOTSTRAP_ADMIN_EMAIL) {
            $actor['role'] = 'Admin';
            $actor['planningRole'] = 'Admin';
            $actor['csRole'] = 'Admin';
            $actor['warehouseRole'] = 'ERP Administrator';
            $actor['qualityRole'] = 'QA Manager';
        }

        return $actor;
    }

    public static function isAdmin(array $actor): bool {
        $checks = array_map('strtolower', [
            (string)($actor['role'] ?? ''),
            (string)($actor['planningRole'] ?? ''),
            (string)($actor['csRole'] ?? ''),
            (string)($actor['warehouseRole'] ?? ''),
        ]);
        return in_array('admin', $checks, true)
            || in_array('erp administrator', $checks, true)
            || strtolower((string)($actor['email'] ?? '')) === self::BOOTSTRAP_ADMIN_EMAIL;
    }

    public static function requireRole(array $allowedRoles): array {
        $actor = self::requireAuth();
        if (self::isAdmin($actor)) {
            return $actor;
        }
        $roles = array_map('strtolower', array_filter([
            $actor['role'] ?? '',
            $actor['planningRole'] ?? '',
            $actor['csRole'] ?? '',
            $actor['warehouseRole'] ?? '',
            $actor['qualityRole'] ?? '',
        ]));
        $allowed = array_map('strtolower', $allowedRoles);
        foreach ($roles as $r) {
            if (in_array($r, $allowed, true)) {
                return $actor;
            }
        }
        Response::error('Forbidden: Insufficient role permissions for this operation.', 403);
        return $actor;
    }

    public static function requireQualityPermission(string $permission): array {
        $actor = self::requireAuth();
        if (self::isAdmin($actor)) {
            return $actor;
        }
        $perms = $actor['qualityPerms'] ?? [];
        if (in_array($permission, $perms, true)) {
            return $actor;
        }

        $qRole = strtolower((string)($actor['qualityRole'] ?? 'none'));
        $rolePerms = match ($qRole) {
            'qa manager' => ['*'],
            'quality release approver' => [
                'view_quality', 'approve_inspection', 'approve_quality_release',
                'issue_coa', 'release_quality_hold', 'view_quality_reports',
            ],
            'qc lead' => [
                'view_quality', 'create_inspection', 'approve_inspection',
                'manage_ncr', 'manage_capa', 'place_quality_hold', 'release_quality_hold',
                'manage_rework', 'manage_supplier_quality', 'manage_customer_complaints',
                'view_quality_reports',
            ],
            'quality inspector' => [
                'view_quality', 'create_inspection', 'manage_ncr',
                'place_quality_hold', 'manage_rework', 'view_quality_reports',
            ],
            'qc viewer' => ['view_quality', 'view_quality_reports'],
            default => [],
        };

        if (in_array('*', $rolePerms, true) || in_array($permission, $rolePerms, true)) {
            return $actor;
        }

        Response::error("Forbidden: Missing Quality permission '{$permission}'.", 403);
        return $actor;
    }

    private static function fetchFirebaseCerts(bool $forceRefresh = false): array {
        $cacheFile = sys_get_temp_dir() . '/packtec_firebase_certs.json';
        if (!$forceRefresh && file_exists($cacheFile) && (time() - filemtime($cacheFile)) < 3600) {
            $cached = json_decode((string)file_get_contents($cacheFile), true);
            if (is_array($cached)) {
                return $cached;
            }
        }

        $ctx = stream_context_create(['http' => ['timeout' => 5]]);
        $raw = @file_get_contents(self::FIREBASE_CERTS_URL, false, $ctx);
        if ($raw === false) {
            return [];
        }
        $certs = json_decode($raw, true);
        if (!is_array($certs)) {
            return [];
        }
        @file_put_contents($cacheFile, $raw);
        return $certs;
    }

    private static function base64UrlEncode(string $data): string {
        return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
    }

    private static function base64UrlDecode(string $data): string {
        $remainder = strlen($data) % 4;
        if ($remainder > 0) {
            $data .= str_repeat('=', 4 - $remainder);
        }
        return base64_decode(strtr($data, '-_', '+/')) ?: '';
    }
}
