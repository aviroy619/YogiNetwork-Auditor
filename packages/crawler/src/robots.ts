export interface RobotsRule {
  allow: boolean;
  path: string;
}

export interface RobotsGroup {
  agents: readonly string[];
  rules: readonly RobotsRule[];
  crawlDelayMs?: number | null;
}

export interface ParsedRobots {
  groups: readonly RobotsGroup[];
  sitemaps: readonly string[];
}

/** Minimal robots.txt parser (Google-style longest-match semantics). */
export function parseRobots(text: string): ParsedRobots {
  const groups: RobotsGroup[] = [];
  const sitemaps: string[] = [];
  let agents: string[] = [];
  let rules: RobotsRule[] = [];
  let crawlDelayMs: number | null = null;
  let inAgentBlock = false;

  const flush = (): void => {
    if (agents.length > 0) {
      groups.push({ agents, rules, crawlDelayMs });
    }
    agents = [];
    rules = [];
    crawlDelayMs = null;
  };

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.split('#')[0]?.trim() ?? '';
    if (line === '') {
      continue;
    }
    const separator = line.indexOf(':');
    if (separator < 0) {
      continue;
    }
    const field = line.slice(0, separator).trim().toLowerCase();
    const value = line.slice(separator + 1).trim();

    if (field === 'user-agent') {
      if (!inAgentBlock) {
        flush();
        inAgentBlock = true;
      }
      if (value !== '') {
        agents.push(value.toLowerCase());
      }
      continue;
    }
    inAgentBlock = false;
    if (field === 'allow') {
      rules.push({ allow: true, path: value });
    } else if (field === 'disallow') {
      if (value !== '') {
        rules.push({ allow: false, path: value });
      }
    } else if (field === 'crawl-delay') {
      const seconds = Number.parseFloat(value);
      if (Number.isFinite(seconds) && seconds >= 0) {
        crawlDelayMs = Math.round(seconds * 1000);
      }
    } else if (field === 'sitemap' && value !== '') {
      sitemaps.push(value);
    }
  }
  flush();
  return { groups, sitemaps };
}

function patternMatches(pattern: string, target: string): boolean {
  const anchored = pattern.endsWith('$');
  const body = anchored ? pattern.slice(0, -1) : pattern;
  const escaped = body
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*');
  try {
    return new RegExp(`^${escaped}${anchored ? '$' : ''}`).test(target);
  } catch {
    return false;
  }
}

/** Returns the groups that apply to a user-agent token (specific beats '*'). */
export function matchingGroups(robots: ParsedRobots, userAgent: string): RobotsGroup[] {
  const token = userAgent.trim().toLowerCase();
  const specific = robots.groups.filter((group) => group.agents.some(
    (agent) => agent !== '*' && token.includes(agent),
  ));
  if (specific.length > 0) {
    return specific;
  }
  return robots.groups.filter((group) => group.agents.includes('*'));
}

export function isPathAllowed(robots: ParsedRobots, pathWithQuery: string, userAgent: string): boolean {
  const groups = matchingGroups(robots, userAgent);
  const rules = groups.flatMap((group) => group.rules)
    .filter((rule) => patternMatches(rule.path, pathWithQuery));
  if (rules.length === 0) {
    return true;
  }
  const longest = Math.max(...rules.map((rule) => rule.path.length));
  return rules
    .filter((rule) => rule.path.length === longest)
    .some((rule) => rule.allow);
}

export function crawlDelayFor(robots: ParsedRobots, userAgent: string): number | null {
  const delays = matchingGroups(robots, userAgent)
    .map((group) => group.crawlDelayMs ?? null)
    .filter((delay): delay is number => delay !== null);
  return delays.length > 0 ? Math.max(...delays) : null;
}
