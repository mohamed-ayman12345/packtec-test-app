<?php
/**
 * PACKTEC ERP — Request Payload Validator & Controlled State-Machine Guards
 */

declare(strict_types=1);

namespace PackTec\Helpers;

class Validator {
    public static function requireString(array $data, string $field, int $maxLen = 255): string {
        $val = trim((string)($data[$field] ?? ''));
        if ($val === '') {
            Response::error("Validation Error: '{$field}' is required.", 422, [$field => 'required']);
        }
        if (mb_strlen($val) > $maxLen) {
            Response::error("Validation Error: '{$field}' exceeds {$maxLen} characters.", 422, [$field => 'max_length']);
        }
        return $val;
    }

    public static function nonNegativeNumber(mixed $value, string $field): float {
        if ($value === null || $value === '') {
            return 0.0;
        }
        if (!is_numeric($value) || (float)$value < 0) {
            Response::error("Validation Error: '{$field}' must be a non-negative number.", 422, [$field => 'non_negative']);
        }
        return (float)$value;
    }

    public static function enum(mixed $value, array $allowed, string $field): string {
        $str = (string)$value;
        if (!in_array($str, $allowed, true)) {
            Response::error("Validation Error: Invalid value '{$str}' for '{$field}'.", 422, [$field => $allowed]);
        }
        return $str;
    }

    /**
     * Controlled Status Transition Validation (Prevents arbitrary status overrides).
     */
    public static function assertInspectionTransition(string $from, string $to): void {
        if ($from === $to) {
            return;
        }
        $map = [
            'Draft'          => ['Scheduled', 'In Progress', 'Closed'],
            'Scheduled'      => ['In Progress', 'On Hold', 'Closed'],
            'In Progress'    => ['Pending Review', 'Approved', 'Rejected', 'On Hold'],
            'Pending Review' => ['Approved', 'Rejected', 'On Hold', 'In Progress'],
            'On Hold'        => ['In Progress', 'Pending Review', 'Approved', 'Rejected', 'Closed'],
            'Approved'       => ['Closed'],
            'Rejected'       => ['In Progress', 'On Hold', 'Closed'],
            'Closed'         => [],
        ];
        if (!in_array($to, $map[$from] ?? [], true)) {
            Response::error("Invalid Quality Inspection transition: '{$from}' -> '{$to}'.", 422);
        }
    }

    public static function assertNcrTransition(string $from, string $to): void {
        if ($from === $to) {
            return;
        }
        $map = [
            'Open'                 => ['Under Investigation', 'Action Required'],
            'Under Investigation'  => ['Action Required', 'Pending Verification'],
            'Action Required'      => ['Pending Verification', 'Under Investigation'],
            'Pending Verification' => ['Closed', 'Action Required'],
            'Closed'               => [],
        ];
        if (!in_array($to, $map[$from] ?? [], true)) {
            Response::error("Invalid NCR transition: '{$from}' -> '{$to}'.", 422);
        }
    }

    public static function assertCapaTransition(string $from, string $to): void {
        if ($from === $to) {
            return;
        }
        $map = [
            'Open'                 => ['In Progress', 'Overdue'],
            'In Progress'          => ['Pending Verification', 'Overdue'],
            'Overdue'              => ['In Progress', 'Pending Verification'],
            'Pending Verification' => ['Closed', 'In Progress'],
            'Closed'               => [],
        ];
        if (!in_array($to, $map[$from] ?? [], true)) {
            Response::error("Invalid CAPA transition: '{$from}' -> '{$to}'.", 422);
        }
    }

    public static function assertQualityReleaseTransition(string $from, string $to): void {
        if ($from === $to) {
            return;
        }
        $map = [
            'Pending'  => ['Approved', 'Rejected'],
            'Approved' => ['Revoked'],
            'Rejected' => ['Pending'],
            'Revoked'  => [],
        ];
        if (!in_array($to, $map[$from] ?? [], true)) {
            Response::error("Invalid Quality Release transition: '{$from}' -> '{$to}'.", 422);
        }
    }
}
