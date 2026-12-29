import type { CheerioAPI } from 'cheerio';
import type { ScriptSampleEvidence, TrackingTagEvidence } from '@yoginetwork/rules-tracking';
import type { AnalyticsScriptEvidence } from './types.js';
import { describeSelector } from './text.js';

export interface AnalyticsExtraction {
  tags: TrackingTagEvidence[];
  scripts: AnalyticsScriptEvidence[];
  inlineSamples: string[];
  /** The same inline samples with the script they came from. Script source, never a payload. */
  inlineScripts: ScriptSampleEvidence[];
}

interface Pattern {
  provider: string;
  identifiers: readonly RegExp[];
  scriptUrl?: RegExp;
  marker: RegExp;
}

const PATTERNS: readonly Pattern[] = [
  {
    provider: 'ga4',
    identifiers: [/\b(G-[A-Z0-9]{4,})\b/g],
    scriptUrl: /googletagmanager\.com\/gtag\/js/i,
    marker: /gtag\(|googletagmanager\.com\/gtag/i,
  },
  {
    provider: 'ua',
    identifiers: [/\b(UA-\d{4,}-\d+)\b/g],
    marker: /UA-\d{4,}-\d+|google-analytics\.com\/analytics\.js/i,
  },
  {
    provider: 'gtm',
    identifiers: [/\b(GTM-[A-Z0-9]{4,})\b/g],
    scriptUrl: /googletagmanager\.com\/gtm\.js/i,
    marker: /googletagmanager\.com\/gtm\.js|GTM-[A-Z0-9]{4,}|dataLayer/i,
  },
  {
    provider: 'google-ads',
    identifiers: [/\b(AW-\d{6,})\b/g],
    marker: /AW-\d{6,}|googleadservices\.com|googlesyndication\.com/i,
  },
  {
    provider: 'meta-pixel',
    identifiers: [/fbq\(\s*['"]init['"]\s*,\s*['"](\d{10,20})['"]/g],
    scriptUrl: /connect\.facebook\.net\/[^/]+\/fbevents\.js/i,
    marker: /connect\.facebook\.net|fbq\(/i,
  },
  {
    provider: 'clarity',
    identifiers: [/clarity\.ms\/tag\/([A-Za-z0-9]{6,})/g],
    scriptUrl: /clarity\.ms\/tag\//i,
    marker: /clarity\.ms|clarity\(/i,
  },
  {
    provider: 'microsoft-uet',
    identifiers: [/ti\s*[:=]\s*['"](\d{6,10})['"]/g],
    scriptUrl: /bat\.bing\.com\/bat\.js/i,
    marker: /bat\.bing\.com|uetq/i,
  },
  {
    provider: 'linkedin-insight',
    identifiers: [/_linkedin_partner_id\s*=\s*['"](\d{4,10})['"]/g],
    scriptUrl: /snap\.licdn\.com|px\.ads\.linkedin\.com/i,
    marker: /snap\.licdn\.com|_linkedin_partner_id/i,
  },
  {
    provider: 'tiktok-pixel',
    identifiers: [/sdkid\s*[:=]\s*['"]([A-Z0-9]{10,})['"]/gi],
    scriptUrl: /analytics\.tiktok\.com\/i18n\/pixel/i,
    marker: /analytics\.tiktok\.com|ttq\./i,
  },
];

function firstMatch(pattern: RegExp, value: string): string | null {
  const flags = pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`;
  const matcher = new RegExp(pattern.source, flags);
  const match = matcher.exec(value);
  return match?.[1]?.trim() ?? null;
}

function scriptProvider(scriptUrl: string | null): string | null {
  if (scriptUrl === null) {
    return null;
  }
  for (const pattern of PATTERNS) {
    if (pattern.scriptUrl?.test(scriptUrl) === true || pattern.marker.test(scriptUrl)) {
      return pattern.provider;
    }
  }
  return null;
}

/**
 * Scans script tags for recognised tracking providers.
 * Detection is static: every tag is reported as `installed`, never as loaded/firing.
 */
export function extractAnalytics($: CheerioAPI, pageOrigin: string): AnalyticsExtraction {
  const tags: TrackingTagEvidence[] = [];
  const scripts: AnalyticsScriptEvidence[] = [];
  const inlineSamples: string[] = [];
  const inlineScripts: ScriptSampleEvidence[] = [];
  const seen = new Set<string>();

  $('script').each((index, element) => {
    const $script = $(element);
    const src = $script.attr('src')?.trim() ?? null;
    const inline = src === null || src === '';
    const code = inline ? $script.text() : '';
    const haystack = `${src ?? ''}\n${code}`;
    const selector = describeSelector('script', $script.attr('id') ?? null, $script.attr('class') ?? null);
    let provider = scriptProvider(src);

    for (const pattern of PATTERNS) {
      if (!pattern.marker.test(haystack)) {
        continue;
      }
      const identifier = firstMatch(pattern.identifiers[0] ?? /(?:)/, haystack);
      const key = `${pattern.provider}:${identifier ?? ''}:${src ?? ''}:${index}`;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      provider = provider ?? pattern.provider;
      tags.push({
        provider: pattern.provider,
        identifier,
        detection: inline ? 'inline' : 'script',
        state: 'installed',
        selector,
        scriptUrl: src,
        consentGranted: null,
        blockIndex: index,
        details: inline ? 'Detected in an inline script (static HTML)' : `Detected in ${src ?? 'script'}`,
      });
    }

    if (inline && code.trim() !== '' && provider !== null && inlineSamples.length < 5) {
      const text = code.trim().slice(0, 2000);
      inlineSamples.push(text);
      inlineScripts.push({ source: selector === 'script' ? `inline script ${index + 1}` : `${selector} (inline script ${index + 1})`, text });
    }

    if (src !== null && src !== '') {
      scripts.push({
        scriptUrl: src,
        inline: false,
        async: $script.attr('async') === undefined ? null : true,
        defer: $script.attr('defer') === undefined ? null : true,
        provider,
        selector,
      });
    }
  });

  void pageOrigin;
  return { tags, scripts, inlineSamples, inlineScripts };
}
