<?php

declare(strict_types=1);

namespace App\Services;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;

/**
 * Native RFC 6238 TOTP (Time-based One-Time Password) engine with replay protection.
 */
class TotpService
{
    private const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

    /**
     * Generate a cryptographically secure Base32 TOTP secret (160-bit).
     */
    public function generateSecret(int $byteLength = 20): string
    {
        return $this->base32Encode(random_bytes($byteLength));
    }

    /**
     * Generate single-use backup recovery codes.
     *
     * @return array<int, string>
     */
    public function generateRecoveryCodes(int $count = 8): array
    {
        $codes = [];
        for ($i = 0; $i < $count; $i++) {
            $codes[] = strtoupper(Str::random(4)) . '-' . strtoupper(Str::random(4));
        }

        return $codes;
    }

    /**
     * Build standard otpauth:// provisioning URI for Authenticator apps.
     */
    public function getProvisioningUri(string $issuer, string $accountEmail, string $secret): string
    {
        $label = rawurlencode("{$issuer}:{$accountEmail}");
        $encodedIssuer = rawurlencode($issuer);

        return "otpauth://totp/{$label}?secret={$secret}&issuer={$encodedIssuer}&algorithm=SHA1&digits=6&period=30";
    }

    /**
     * Compute the 6-digit TOTP code for a given 30-second time slice.
     */
    public function getCodeForSlice(string $secret, int $timeSlice): string
    {
        $binaryKey = $this->base32Decode($secret);
        $timeBytes = pack('J', $timeSlice);
        $hash = hash_hmac('sha1', $timeBytes, $binaryKey, true);

        $offset = ord($hash[19]) & 0x0F;
        $truncated = (
            ((ord($hash[$offset]) & 0x7F) << 24)
            | ((ord($hash[$offset + 1]) & 0xFF) << 16)
            | ((ord($hash[$offset + 2]) & 0xFF) << 8)
            | (ord($hash[$offset + 3]) & 0xFF)
        );

        $otp = $truncated % 1_000_000;

        return str_pad((string) $otp, 6, '0', STR_PAD_LEFT);
    }

    /**
     * Verify a 6-digit TOTP code within the allowed time window and guard against code replay.
     */
    public function verifyCode(string $secret, string $code, int $window = 1, ?int $userId = null): bool
    {
        $normalized = trim($code);
        if (preg_match('/^\d{6}$/', $normalized) !== 1) {
            return false;
        }

        $currentSlice = (int) floor(time() / 30);

        for ($offset = -$window; $offset <= $window; $offset++) {
            $slice = $currentSlice + $offset;
            $expected = $this->getCodeForSlice($secret, $slice);

            if (hash_equals($expected, $normalized)) {
                if ($userId !== null) {
                    $replayKey = "totp_used:{$userId}:{$slice}";
                    if (Cache::has($replayKey)) {
                        return false;
                    }
                    Cache::put($replayKey, true, 120);
                }

                return true;
            }
        }

        return false;
    }

    protected function base32Encode(string $binary): string
    {
        $output = '';
        $buffer = 0;
        $bitsLeft = 0;

        for ($i = 0, $len = strlen($binary); $i < $len; $i++) {
            $buffer = ($buffer << 8) | ord($binary[$i]);
            $bitsLeft += 8;

            while ($bitsLeft >= 5) {
                $bitsLeft -= 5;
                $output .= self::BASE32_ALPHABET[($buffer >> $bitsLeft) & 0x1F];
            }
        }

        if ($bitsLeft > 0) {
            $output .= self::BASE32_ALPHABET[($buffer << (5 - $bitsLeft)) & 0x1F];
        }

        return $output;
    }

    protected function base32Decode(string $encoded): string
    {
        $clean = strtoupper(str_replace('=', '', trim($encoded)));
        $buffer = 0;
        $bitsLeft = 0;
        $output = '';

        for ($i = 0, $len = strlen($clean); $i < $len; $i++) {
            $pos = strpos(self::BASE32_ALPHABET, $clean[$i]);
            if ($pos === false) {
                continue;
            }

            $buffer = ($buffer << 5) | $pos;
            $bitsLeft += 5;

            if ($bitsLeft >= 8) {
                $bitsLeft -= 8;
                $output .= chr(($buffer >> $bitsLeft) & 0xFF);
            }
        }

        return $output;
    }
}
