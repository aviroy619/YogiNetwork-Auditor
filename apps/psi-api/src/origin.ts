export type OriginDecision = { allowed: boolean; matchedOrigin?: string };

export function allowedOrigins(value: string | undefined): string[] {
  return (value ?? '').split(',').map((origin) => origin.trim()).filter(Boolean);
}

export function decideOrigin(input: { configured: string | undefined; requestOrigin: string | undefined; requiresOrigin: boolean }): OriginDecision {
  if (!input.requestOrigin) return input.requiresOrigin ? { allowed: false } : { allowed: true };
  const matchedOrigin = allowedOrigins(input.configured).find((origin) => origin === input.requestOrigin);
  return matchedOrigin ? { allowed: true, matchedOrigin } : { allowed: false };
}
