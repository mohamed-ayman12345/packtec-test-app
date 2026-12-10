<?php
/**
 * PACKTEC ERP — Central Request Middleware, Rate Limiter & Exception Handler
 */

declare(strict_types=1);

namespace PackTec\Helpers;

use Throwable;

class Middleware {
    public static function registerExceptionHandler(): void {
        set_exception_handler(static function (Throwable $e): void {
            error_log('PackTec API Unhandled Exception: ' . $e->getMessage() . ' in ' . $e->getFile() . ':' . $e->getLine());
            $code = ($e->getCode() >= 400 && $e->getCode() < 600) ? (int)$e->getCode() : 500;
            $safeMessage = $code < 500 ? $e->getMessage() : 'Internal server error.';
            Response::error($safeMessage, $code);
        });
    }

    /**
     * Token-bucket style lightweight sliding window rate limiter (temp file backed).
     */
    public static function enforceRateLimit(int $maxRequestsPerMinute = 180): void {
        $ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
        $bucketKey = sha1($ip . '|' . (int)floor(time() / 60));
        $file = sys_get_temp_dir() . "/packtec_rl_{$bucketKey}.cnt";
        $count = 0;
        if (file_exists($file)) {
            $count = (int)@file_get_contents($file);
        }
        $count++;
        @file_put_contents($file, (string)$count, LOCK_EX);
        header("X-RateLimit-Limit: {$maxRequestsPerMinute}");
        header('X-RateLimit-Remaining: ' . max(0, $maxRequestsPerMinute - $count));
        if ($count > $maxRequestsPerMinute) {
            Response::error('Too many requests. Please slow down and retry shortly.', 429);
        }
    }

    public static function requireIdempotencyKey(): ?string {
        $raw = $_SERVER['HTTP_X_IDEMPOTENCY_KEY'] ?? '';
        $clean = trim((string)$raw);
        if ($clean === '') {
            return null;
        }
        return preg_replace('/[^a-zA-Z0-9_\-:]/', '', $clean) ?: null;
    }
}
