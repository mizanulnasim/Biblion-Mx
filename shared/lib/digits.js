// Digits and mobile numbers as people type them, read one way by the
// browser and the server.

const BN_ZERO = 0x09e6;

// Bangla digits as Latin digits.
export function latinDigits(text) {
  return String(text).replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - BN_ZERO));
}

// The 11-digit form of a Bangladeshi mobile (from +8801…, 8801…, 01…, with
// spaces or dashes, in English or Bangla digits), or ''.
export function mobileOf(text) {
  const digits = latinDigits(text || '').replace(/\D/g, '').replace(/^880/, '0');
  return /^01\d{9}$/.test(digits) ? digits : '';
}
