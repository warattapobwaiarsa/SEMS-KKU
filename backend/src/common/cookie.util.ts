export const SESSION_COOKIE_NAME = 'sems_session';

/**
 * Parses an HTTP Cookie header string into a key-value map.
 */
export function parseCookies(
  cookieHeader: string | string[] | undefined,
): Record<string, string> {
  if (!cookieHeader) {
    return {};
  }

  const raw = Array.isArray(cookieHeader)
    ? cookieHeader.join('; ')
    : cookieHeader;
  const cookies: Record<string, string> = {};

  for (const part of raw.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) {
      continue;
    }

    const key = part.slice(0, eqIndex).trim();
    const value = part.slice(eqIndex + 1).trim();
    if (!key) {
      continue;
    }

    try {
      cookies[key] = decodeURIComponent(value);
    } catch {
      cookies[key] = value;
    }
  }

  return cookies;
}

/**
 * Extracts the SEMS session ID from request headers.
 */
export function extractSessionId(
  headers: Record<string, string | string[] | undefined>,
): string | undefined {
  const cookies = parseCookies(headers['cookie']);
  const sessionId = cookies[SESSION_COOKIE_NAME];
  return sessionId && sessionId.trim().length > 0
    ? sessionId.trim()
    : undefined;
}
