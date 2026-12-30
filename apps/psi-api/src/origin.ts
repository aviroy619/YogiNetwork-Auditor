export type OriginDecision = { allowed: boolean; matchedOrigin?: string };

/**
 * Firefox gives an extension a different random origin on every computer, so its origin cannot be listed.
 * This entry accepts any of them; the daily limits still apply.
 */
const FIREFOX_EXTENSIONS = 'moz-extension://*';
const FIREFOX_ORIGIN = /^moz-extension:\/\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export function allowedOrigins(value: string | undefined): string[] {
  return (value ?? '').split(',').map((origin) => origin.trim()).filter(Boolean);
}

export function decideOrigin(input: { configured: string | undefined; requestOrigin: string | undefined; requiresOrigin: boolean }): OriginDecision {
  if (!input.requestOrigin) return input.requiresOrigin ? { allowed: false } : { allowed: true };
  const requestOrigin = input.requestOrigin;
  const allowed = allowedOrigins(input.configured).some((origin) =>
    origin === FIREFOX_EXTENSIONS ? FIREFOX_ORIGIN.test(requestOrigin) : origin === requestOrigin);
  return allowed ? { allowed: true, matchedOrigin: requestOrigin } : { allowed: false };
}
