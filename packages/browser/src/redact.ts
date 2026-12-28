const SENSITIVE_QUERY = /^(access_token|id_token|token|key|api_key|apikey|password|pass|pwd|auth|authorization|session|sid|secret|email|e-mail|phone|tel|name|address|card|cc|ssn)$/i;
const SENSITIVE_HEADERS = /^(set-cookie|set-cookie2|cookie|authorization|proxy-authorization|x-api-key|api-key|x-auth-token)$/i;
const MAX_URL_LENGTH = 500;

/** Removes credentials and sensitive query values before retaining a network URL. */
export function redactNetworkUrl(raw: string): string {
  try {
    const url = new URL(raw);
    url.username = '';
    url.password = '';
    url.hash = '';
    url.searchParams.forEach((_value, key) => {
      if (SENSITIVE_QUERY.test(key)) {
        url.searchParams.set(key, '[redacted]');
      }
    });
    const value = url.toString();
    return value.length > MAX_URL_LENGTH ? `${value.slice(0, MAX_URL_LENGTH)}…` : value;
  } catch {
    const withoutQuery = raw.split('?')[0] ?? raw;
    return withoutQuery.length > MAX_URL_LENGTH ? `${withoutQuery.slice(0, MAX_URL_LENGTH)}…` : withoutQuery;
  }
}

/** Drops cookies/authorization headers and normalizes header names. */
export function sanitizeHeaders(headers: Readonly<Record<string, string>>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [name, value] of Object.entries(headers)) {
    const key = name.toLowerCase();
    if (SENSITIVE_HEADERS.test(key)) {
      continue;
    }
    out[key] = value.length > 300 ? `${value.slice(0, 300)}…` : value;
  }
  return out;
}

/** Keeps error messages useful but strips embedded credentials/query values. */
export function sanitizeError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message
    .replace(/https?:\/\/[^\s"'<>]+/g, (match) => redactNetworkUrl(match))
    .slice(0, 300);
}
