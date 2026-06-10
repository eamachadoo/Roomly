const DEFAULT_ERROR_MESSAGE = 'Something went wrong. Please try again.';

function getRawMessage(error: unknown): string {
  if (error instanceof Error) return error.message.trim();
  if (typeof error === 'string') return error.trim();
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    return typeof message === 'string' ? message.trim() : '';
  }
  return '';
}

function getRpcDescription(message: string): string | null {
  return message.match(/desc\s*=\s*(.+)$/i)?.[1]?.trim() ?? null;
}

function includesAny(value: string, patterns: string[]): boolean {
  return patterns.some(pattern => value.includes(pattern));
}

export function getFriendlyErrorMessage(error: unknown, fallback = DEFAULT_ERROR_MESSAGE): string {
  const rawMessage = getRawMessage(error);
  if (!rawMessage) return fallback;

  const rpcDescription = getRpcDescription(rawMessage);
  const candidate = rpcDescription || rawMessage;
  const normalized = candidate.toLowerCase();
  const rawNormalized = rawMessage.toLowerCase();

  if (includesAny(normalized, ['network request failed', 'failed to fetch'])) {
    return 'Could not reach the server. Check your connection and try again.';
  }
  if (includesAny(normalized, ['invalid email/phone or password', 'invalid credentials'])) {
    return 'Email/phone or password is incorrect.';
  }
  if (includesAny(normalized, ['phone number already exists', 'phone already exists'])) {
    return 'An account with this phone number already exists.';
  }
  if (includesAny(normalized, ['email already exists'])) {
    return 'An account with this email already exists.';
  }
  if (includesAny(normalized, ['invalid or expired invite code', 'invalid or expired code'])) {
    return 'That household code is invalid or expired.';
  }
  if (includesAny(normalized, ['code is required'])) {
    return 'Household code is required.';
  }
  if (includesAny(normalized, ['not authenticated', 'unauthenticated', 'invalid or expired session', 'session expired'])) {
    return 'Your session expired. Please log in again.';
  }
  if (includesAny(normalized, ['permission denied', 'forbidden', 'only the household owner', 'only owner'])) {
    return 'You do not have permission to do that.';
  }
  if (includesAny(normalized, ['user not found'])) {
    return 'We could not find that user.';
  }
  if (includesAny(normalized, ['household not found'])) {
    return 'We could not find that household.';
  }
  if (includesAny(normalized, ['failed to generate invite code', 'failed to generate code'])) {
    return 'Could not create an invite code. Please try again.';
  }
  if (includesAny(normalized, ['failed to rename household', 'failed to update household config'])) {
    return 'Could not save the household settings. Please try again.';
  }
  if (includesAny(normalized, ['failed to remove member'])) {
    return 'Could not remove that member. Please try again.';
  }
  if (includesAny(normalized, ['failed to create household'])) {
    return 'Could not create the household. Please try again.';
  }
  if (includesAny(normalized, ['failed to update account', 'failed to save'])) {
    return 'Could not save your changes. Please try again.';
  }
  if (includesAny(normalized, ['failed to create chore', 'failed to update chore', 'failed to delete chore'])) {
    return 'Could not save that chore. Please try again.';
  }
  if (includesAny(normalized, ['failed to save schedule'])) {
    return 'Could not save your schedule. Please try again.';
  }
  if (includesAny(normalized, ['failed to log expense', 'failed to settle debt', 'failed to send reminder'])) {
    return 'Could not update expenses. Please try again.';
  }

  if (includesAny(rawNormalized, [
    'rpc error',
    'server returned non-json response',
    'non-json response',
    'http ',
    'grpc',
    'json.parse',
    'unexpected token',
  ])) {
    return fallback;
  }

  return candidate;
}
