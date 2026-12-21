export const VALIDATION_RULES = {
  USERNAME_REGEX: /^[a-z0-9_]{3,24}$/,
  NAME_MIN: 2,
  NAME_MAX: 60,
  BIO_MAX: 240,
  SERIES_TITLE_MAX: 120,
  SERIES_SYNOPSIS_MAX: 2000,
  COMMENT_MAX: 1000,
  NOTE_MAX: 1200,
  SUGGESTION_TITLE_MAX: 120,
  SUGGESTION_DESC_MAX: 1500,
} as const;

export function sanitizeText(input: string, maxLength = 2000): string {
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLength);
}

export function validateUsername(raw: string): { valid: boolean; normalized: string; error?: string } {
  const normalized = raw.trim().toLowerCase().replace(/^@+/, '');
  if (!normalized) {
    return { valid: false, normalized, error: 'Informe um apelido público.' };
  }
  if (normalized.length < 3 || normalized.length > 24) {
    return { valid: false, normalized, error: 'O apelido deve ter entre 3 e 24 caracteres.' };
  }
  if (!VALIDATION_RULES.USERNAME_REGEX.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Use apenas letras minúsculas, números e underline (_).',
    };
  }
  return { valid: true, normalized };
}

export function formatBrazilianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 11);
  if (digits.length === 0) return '';
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7, 11)}`;
}

export function validateBrazilianPhone(raw: string): { valid: boolean; formatted: string; error?: string } {
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 11) {
    return {
      valid: false,
      formatted: formatBrazilianPhone(raw),
      error: 'Informe um telefone brasileiro válido com DDD (10 ou 11 dígitos).',
    };
  }
  const ddd = Number(digits.slice(0, 2));
  if (ddd < 11 || ddd > 99) {
    return {
      valid: false,
      formatted: formatBrazilianPhone(raw),
      error: 'DDD brasileiro inválido.',
    };
  }
  if (digits.length === 11 && digits[2] !== '9') {
    return {
      valid: false,
      formatted: formatBrazilianPhone(raw),
      error: 'Celular com 11 dígitos deve iniciar com 9 após o DDD.',
    };
  }
  return { valid: true, formatted: formatBrazilianPhone(digits) };
}

export function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}
