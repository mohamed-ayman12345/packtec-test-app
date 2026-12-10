<?php
/**
 * PACKTEC ERP — Standard API Response, Security Headers & Pagination Formatter
 */

declare(strict_types=1);

namespace PackTec\Helpers;

class Response {
    private static bool $corsInitialized = false;

    public static function enableCors(): void {
        if (self::$corsInitialized) {
            return;
        }
        self::$corsInitialized = true;

        header('X-Content-Type-Options: nosniff');
        header('X-Frame-Options: DENY');
        header('Referrer-Policy: strict-origin-when-cross-origin');
        header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');

        $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
        $allowedRaw = getenv('ALLOWED_ORIGINS') ?: getenv('ALLOWED_ORIGIN') ?: '';
        $allowedList = array_filter(array_map('trim', explode(',', $allowedRaw)));

        if ($origin !== '' && in_array($origin, $allowedList, true)) {
            header("Access-Control-Allow-Origin: {$origin}");
            header('Access-Control-Allow-Credentials: true');
            header('Vary: Origin');
        } elseif (!empty($allowedList)) {
            header('Access-Control-Allow-Origin: ' . $allowedList[0]);
            header('Vary: Origin');
        }

        header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS');
        header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With, X-Idempotency-Key');

        if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
            http_response_code(204);
            exit;
        }
    }

    public static function json(mixed $data, int $statusCode = 200, string $message = 'Success', ?array $meta = null): void {
        self::enableCors();
        http_response_code($statusCode);
        header('Content-Type: application/json; charset=utf-8');

        $payload = [
            'success'   => $statusCode >= 200 && $statusCode < 300,
            'message'   => $message,
            'data'      => $data,
            'timestamp' => gmdate('Y-m-d\TH:i:s\Z'),
        ];
        if ($meta !== null) {
            $payload['meta'] = $meta;
        }

        echo json_encode($payload, JSON_UNESCAPED_UNICODE);
        exit;
    }

    public static function error(string $message, int $statusCode = 400, array $errors = []): void {
        self::enableCors();
        http_response_code($statusCode);
        header('Content-Type: application/json; charset=utf-8');

        echo json_encode([
            'success'   => false,
            'error'     => $message,
            'message'   => $message,
            'errors'    => $errors,
            'timestamp' => gmdate('Y-m-d\TH:i:s\Z'),
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    public static function getJsonInput(): array {
        $raw = file_get_contents('php://input');
        if ($raw === false || trim($raw) === '') {
            return [];
        }
        $data = json_decode($raw, true);
        if (json_last_error() !== JSON_ERROR_NONE || !is_array($data)) {
            self::error('Malformed JSON request body.', 400);
        }
        return $data;
    }

    public static function getPagination(): array {
        $page = max(1, (int)($_GET['page'] ?? 1));
        $perPage = min(200, max(1, (int)($_GET['per_page'] ?? $_GET['limit'] ?? 50)));
        $offset = ($page - 1) * $perPage;
        return ['page' => $page, 'per_page' => $perPage, 'offset' => $offset];
    }
}
