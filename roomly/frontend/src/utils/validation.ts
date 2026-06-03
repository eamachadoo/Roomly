export const INPUT_LIMITS = {
  emailMax: 254,
  passwordMin: 8,
  nameMin: 2,
  nameMax: 50,
  householdNameMin: 2,
  householdNameMax: 50,
};

type ValidationResult = {
  value: string;
  error?: string;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PERSON_NAME_PATTERN = /^[\p{L}\p{M}][\p{L}\p{M} .'-]*$/u;
const HOUSEHOLD_NAME_PATTERN = /^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} .,'&-]*$/u;

export function sanitizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function sanitizePhone(value: string): string {
  return value.trim().replace(/[\s().-]/g, '');
}

export function sanitizeDisplayText(value: string): string {
  return value.replace(/[\u0000-\u001f\u007f]/g, '').trim().replace(/\s+/g, ' ');
}

export function validateEmail(value: string): ValidationResult {
  const email = sanitizeEmail(value);

  if (!email) {
    return { value: email, error: 'Email is required.' };
  }
  if (email.length > INPUT_LIMITS.emailMax || !EMAIL_PATTERN.test(email)) {
    return { value: email, error: 'Please enter a valid email address.' };
  }

  return { value: email };
}

export function validatePhone(value: string): ValidationResult {
  const phone = sanitizePhone(value);

  if (!phone) {
    return { value: phone, error: 'Phone number is required.' };
  }

  return { value: phone };
}

export function validateLoginIdentifier(value: string): ValidationResult {
  const trimmed = value.trim();

  if (!trimmed) {
    return { value: trimmed, error: 'Email or phone number is required.' };
  }

  if (trimmed.includes('@')) {
    return validateEmail(trimmed);
  }

  const phone = validatePhone(trimmed);
  if (phone.error) {
    return { value: phone.value, error: 'Please enter a valid email address or phone number.' };
  }

  return phone;
}

export function validatePassword(value: string): string | undefined {
  if (!value) {
    return 'Password is required.';
  }
  if (value.length < INPUT_LIMITS.passwordMin) {
    return `Password must be at least ${INPUT_LIMITS.passwordMin} characters.`;
  }

  return undefined;
}

export function validatePersonName(value: string): ValidationResult {
  const name = sanitizeDisplayText(value);

  if (!name) {
    return { value: name, error: 'Name is required.' };
  }
  if (name.length < INPUT_LIMITS.nameMin || name.length > INPUT_LIMITS.nameMax) {
    return { value: name, error: `Name must be between ${INPUT_LIMITS.nameMin} and ${INPUT_LIMITS.nameMax} characters.` };
  }
  if (!PERSON_NAME_PATTERN.test(name)) {
    return { value: name, error: 'Name can only include letters, spaces, apostrophes, hyphens, and periods.' };
  }

  return { value: name };
}

export function validateHouseholdName(value: string): ValidationResult {
  const name = sanitizeDisplayText(value);

  if (!name) {
    return { value: name, error: 'Household name is required.' };
  }
  if (name.length < INPUT_LIMITS.householdNameMin || name.length > INPUT_LIMITS.householdNameMax) {
    return {
      value: name,
      error: `Household name must be between ${INPUT_LIMITS.householdNameMin} and ${INPUT_LIMITS.householdNameMax} characters.`,
    };
  }
  if (!HOUSEHOLD_NAME_PATTERN.test(name)) {
    return {
      value: name,
      error: 'Household name can only include letters, numbers, spaces, apostrophes, hyphens, periods, commas, and ampersands.',
    };
  }

  return { value: name };
}
