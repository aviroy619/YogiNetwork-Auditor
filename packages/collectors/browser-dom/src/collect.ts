import type {
  BrowserBusinessEvidence,
  BrowserConsentControl,
  BrowserConsentEvidence,
  BrowserCtaMeasurement,
  BrowserDomEvidence,
  BrowserDomOptions,
  BrowserFormFieldMeasurement,
  BrowserFormMeasurement,
  BrowserHeadingEvidence,
  BrowserImageMeasurement,
  BrowserInteractiveMeasurement,
  BrowserLimitation,
  BrowserLinkEvidence,
  BrowserMainContentEvidence,
  BrowserOverlapEvidence,
  BrowserPerformanceEvidence,
  BrowserPopupEvidence,
  BrowserResourceTiming,
  BrowserStickyEvidence,
  BrowserStructuredDataEvidence,
  BrowserSubmitMeasurement,
} from './types.js';

/**
 * Collects rendered DOM evidence in the browser. This function is fully
 * self-contained (no imports at runtime) so it can run in a Chrome extension
 * content script and be serialized by Playwright into `page.evaluate`.
 */
export function collectBrowserDomEvidence(options: BrowserDomOptions): BrowserDomEvidence {
  const doc = document;
  const win = window;
  const viewport = { ...options.viewport };
  const maxHtmlChars = options.maxRenderedHtmlChars ?? 2_000_000;
  const maxTextChars = options.maxTextChars ?? 50_000;
  const maxInteractive = options.maxInteractiveElements ?? 200;
  const maxOverlaps = options.maxOverlaps ?? 50;
  const maxResources = options.maxResourceEntries ?? 300;
  const limitations: BrowserLimitation[] = [];

  function normalizeText(value: string): string {
    return value.replace(/\s+/g, ' ').trim();
  }

  function textOf(element: Element): string {
    const inner = (element as HTMLElement).innerText;
    const raw = typeof inner === 'string' && inner !== '' ? inner : element.textContent ?? '';
    return normalizeText(raw);
  }

  const NON_CONTENT_TAGS = ['script', 'style', 'noscript', 'template'];

  /** Visible-looking text of a subtree, excluding script, style and other non-content elements. */
  function contentTextOf(root: Element): string {
    const parts: string[] = [];
    const walk = (node: Node): void => {
      node.childNodes.forEach((child) => {
        if (child.nodeType === Node.TEXT_NODE) {
          parts.push(child.textContent ?? '');
        } else if (child.nodeType === Node.ELEMENT_NODE && !NON_CONTENT_TAGS.includes((child as Element).tagName.toLowerCase())) {
          walk(child);
        }
      });
    };
    walk(root);
    return normalizeText(parts.join(' '));
  }

  function rectOf(element: Element) {
    const rect = element.getBoundingClientRect();
    return {
      x: Math.round(rect.x * 100) / 100,
      y: Math.round(rect.y * 100) / 100,
      width: Math.round(rect.width * 100) / 100,
      height: Math.round(rect.height * 100) / 100,
    };
  }

  function intersectsViewport(rect: { x: number; y: number; width: number; height: number }): boolean {
    return rect.width > 0
      && rect.height > 0
      && rect.x < viewport.width
      && rect.x + rect.width > 0
      && rect.y < viewport.height
      && rect.y + rect.height > 0;
  }

  function isVisible(element: Element): boolean {
    const style = win.getComputedStyle(element);
    if (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse') {
      return false;
    }
    if (style.opacity !== '' && Number(style.opacity) === 0) {
      return false;
    }
    if ((element as HTMLElement).hidden === true) {
      return false;
    }
    const rect = element.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function selectorFor(element: Element): string {
    const parts: string[] = [];
    let node: Element | null = element;
    let depth = 0;
    while (node !== null && depth < 4) {
      const tag = node.tagName.toLowerCase();
      const id = node.getAttribute('id');
      if (id !== null && /^[A-Za-z][\w-]*$/.test(id)) {
        parts.unshift(`#${id}`);
        break;
      }
      let part = tag;
      const classes = (node.getAttribute('class') ?? '')
        .split(/\s+/)
        .filter((entry) => /^[A-Za-z_-][\w-]*$/.test(entry))
        .slice(0, 2);
      if (classes.length > 0) {
        part += `.${classes.join('.')}`;
      }
      const current: Element = node;
      const parent: Element | null = current.parentElement;
      if (parent !== null) {
        const siblings: Element[] = Array.from(parent.children);
        const sameTag: Element[] = siblings.filter((child: Element) => child.tagName === current.tagName);
        if (sameTag.length > 1) {
          part += `:nth-of-type(${sameTag.indexOf(current) + 1})`;
        }
      }
      parts.unshift(part);
      node = parent;
      depth += 1;
    }
    return parts.length > 0 ? parts.join(' > ') : element.tagName.toLowerCase();
  }

  function resolveUrl(href: string): URL | undefined {
    const trimmed = href.trim();
    if (trimmed === '') {
      return undefined;
    }
    try {
      return new URL(trimmed, win.location.href);
    } catch {
      return undefined;
    }
  }

  function intersectionArea(
    a: { x: number; y: number; width: number; height: number },
    b: { x: number; y: number; width: number; height: number },
  ): number {
    const width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
    const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
    return width > 0 && height > 0 ? width * height : 0;
  }

  function overlapRatio(
    a: { x: number; y: number; width: number; height: number },
    b: { x: number; y: number; width: number; height: number },
  ): number {
    const smaller = Math.min(a.width * a.height, b.width * b.height);
    return smaller <= 0 ? 0 : intersectionArea(a, b) / smaller;
  }

  function accessibleNameOf(element: Element): string | null {
    const aria = normalizeText(element.getAttribute('aria-label') ?? '');
    if (aria !== '') {
      return aria;
    }
    const labelledBy = element.getAttribute('aria-labelledby');
    if (labelledBy !== null) {
      const text = labelledBy
        .split(/\s+/)
        .map((id) => {
          const target = doc.getElementById(id);
          return target === null ? '' : textOf(target);
        })
        .filter((entry) => entry !== '')
        .join(' ');
      if (text !== '') {
        return normalizeText(text);
      }
    }
    const title = normalizeText(element.getAttribute('title') ?? '');
    if (title !== '') {
      return title;
    }
    const imageAlt = element.querySelector('img[alt]');
    if (imageAlt !== null) {
      const alt = normalizeText(imageAlt.getAttribute('alt') ?? '');
      if (alt !== '') {
        return alt;
      }
    }
    return null;
  }

  function isTel(href: string): boolean {
    return href.trim().toLowerCase().startsWith('tel:');
  }

  function isMailto(href: string): boolean {
    return href.trim().toLowerCase().startsWith('mailto:');
  }

  function isWhatsapp(href: string): boolean {
    const lower = href.trim().toLowerCase();
    if (lower.startsWith('whatsapp:')) {
      return true;
    }
    const url = resolveUrl(href);
    if (url === undefined) {
      return false;
    }
    const host = url.hostname.toLowerCase();
    return host === 'wa.me' || host.endsWith('.wa.me') || host === 'api.whatsapp.com';
  }

  function isMaps(href: string): boolean {
    const url = resolveUrl(href);
    if (url === undefined) {
      return false;
    }
    if (url.protocol === 'geo:') {
      return true;
    }
    const host = url.hostname.toLowerCase();
    if (host.includes('google.') && url.pathname.startsWith('/maps')) {
      return true;
    }
    return /(^|\.)(maps\.google\.[a-z.]+|maps\.apple\.com|openstreetmap\.org|bing\.com|goo\.gl)$/.test(host);
  }

  function isUsablePhone(value: string): boolean {
    const digits = value.replace(/\D/g, '').length;
    return digits >= 7 && digits <= 15;
  }

  function unique(values: readonly string[]): string[] {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const value of values) {
      const trimmed = value.trim();
      if (trimmed !== '' && !seen.has(trimmed)) {
        seen.add(trimmed);
        out.push(trimmed);
      }
    }
    return out;
  }

  function isRecord(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function typeNames(value: unknown): string[] {
    const raw = Array.isArray(value) ? value : [value];
    const out: string[] = [];
    for (const entry of raw) {
      if (typeof entry !== 'string') {
        continue;
      }
      const compact = entry.trim().replace(/^https?:\/\/schema\.org\//i, '').replace(/^schema:/i, '');
      const parts = compact.split(/[\/#]/).filter((part) => part !== '');
      const name = parts[parts.length - 1];
      if (name !== undefined && name !== '') {
        out.push(name);
      }
    }
    return unique(out);
  }

  function collectJsonLdNodes(value: unknown, out: Record<string, unknown>[], depth = 0): void {
    if (depth > 5 || value === null || typeof value !== 'object') {
      return;
    }
    if (Array.isArray(value)) {
      for (const entry of value) {
        collectJsonLdNodes(entry, out, depth + 1);
      }
      return;
    }
    const record = value as Record<string, unknown>;
    if ('@graph' in record) {
      collectJsonLdNodes(record['@graph'], out, depth + 1);
    }
    out.push(record);
  }

  function formatAddress(value: unknown): string | null {
    if (typeof value === 'string' && value.trim() !== '') {
      return normalizeText(value);
    }
    if (!isRecord(value)) {
      return null;
    }
    const parts = ['streetAddress', 'addressLocality', 'addressRegion', 'postalCode', 'addressCountry']
      .map((key) => (typeof value[key] === 'string' ? normalizeText(String(value[key])) : ''))
      .filter((entry) => entry !== '');
    return parts.length > 0 ? parts.join(', ') : null;
  }

  const documentElement = doc.documentElement;
  const body = doc.body;
  const scrollWidth = Math.max(documentElement.scrollWidth, body?.scrollWidth ?? 0);
  const clientWidth = Math.max(documentElement.clientWidth, viewport.width);
  const horizontalOverflowPx = Math.max(0, scrollWidth - clientWidth);

  const mainSelectors = ['main', '[role="main"]', 'article', '#content', '.content'];
  let mainElement: Element | null = null;
  for (const selector of mainSelectors) {
    const candidate = doc.querySelector(selector);
    if (candidate !== null && contentTextOf(candidate) !== '') {
      mainElement = candidate;
      break;
    }
  }
  // Body fallback: only when no explicit main region has content and the body does.
  // The selector stays 'body' so an explicit main region is always distinguishable.
  const usesBodyFallback = mainElement === null && contentTextOf(body) !== '';
  const contentRoot: Element | null = mainElement ?? (usesBodyFallback ? body : null);
  const mainTextRaw = contentRoot === null
    ? ''
    : mainElement !== null ? textOf(mainElement) : contentTextOf(contentRoot);
  if (contentRoot === null) {
    limitations.push({ code: 'no-main-content', message: 'No main content region or meaningful body content was found in the rendered DOM.' });
  }
  const mainContent: BrowserMainContentEvidence = {
    selector: contentRoot === null ? null : selectorFor(contentRoot),
    text: mainTextRaw.slice(0, maxTextChars),
    rect: contentRoot === null ? null : rectOf(contentRoot),
    visible: contentRoot === null ? false : isVisible(contentRoot),
  };
  if (mainTextRaw.length > maxTextChars) {
    limitations.push({ code: 'text-truncated', message: `Main content text was truncated at ${maxTextChars} characters.` });
  }

  const bodyTextRaw = normalizeText(body === null ? '' : (body as HTMLElement).innerText || body.textContent || '');
  const bodyText = bodyTextRaw.slice(0, maxTextChars);

  const headings: BrowserHeadingEvidence[] = [];
  doc.querySelectorAll('h1, h2, h3, h4, h5, h6').forEach((element) => {
    const text = textOf(element);
    if (text === '') {
      return;
    }
    const rect = rectOf(element);
    headings.push({
      level: Number.parseInt(element.tagName.slice(1), 10),
      selector: selectorFor(element),
      tag: element.tagName.toLowerCase(),
      text,
      rect,
      visible: isVisible(element),
      inViewport: intersectsViewport(rect),
    });
  });

  const links: BrowserLinkEvidence[] = [];
  doc.querySelectorAll<HTMLAnchorElement>('a[href]').forEach((element) => {
    const href = (element.getAttribute('href') ?? '').trim();
    if (href === '') {
      return;
    }
    const resolved = resolveUrl(href);
    const rect = rectOf(element);
    links.push({
      selector: selectorFor(element),
      tag: 'a',
      text: textOf(element),
      href,
      resolvedUrl: resolved === undefined ? null : resolved.toString(),
      accessibleName: accessibleNameOf(element),
      rel: element.getAttribute('rel'),
      target: element.getAttribute('target'),
      internal: resolved !== undefined && resolved.hostname.toLowerCase() === win.location.hostname.toLowerCase(),
      rect,
      visible: isVisible(element),
      inViewport: intersectsViewport(rect),
    });
  });

  const renderedHtmlRaw = documentElement.outerHTML;
  const renderedHtmlTruncated = renderedHtmlRaw.length > maxHtmlChars;
  if (renderedHtmlTruncated) {
    limitations.push({ code: 'rendered-html-truncated', message: `Rendered HTML was truncated at ${maxHtmlChars} characters.` });
  }

  const jsonLd: unknown[] = [];
  const jsonLdNodes: Record<string, unknown>[] = [];
  let jsonLdParseErrors = 0;
  doc.querySelectorAll('script[type="application/ld+json"]').forEach((script) => {
    try {
      const parsed: unknown = JSON.parse(script.textContent ?? '');
      jsonLd.push(parsed);
      collectJsonLdNodes(parsed, jsonLdNodes);
    } catch {
      jsonLdParseErrors += 1;
    }
  });
  const structuredTypes = unique(jsonLdNodes.flatMap((node) => typeNames(node['@type'])));
  const structuredData: BrowserStructuredDataEvidence = {
    jsonLd,
    jsonLdParseErrors,
    microdataScopes: doc.querySelectorAll('[itemscope]').length,
    rdfaScopes: doc.querySelectorAll('[typeof]').length,
    types: structuredTypes,
  };

  const businessNames: string[] = [];
  const businessAddresses: string[] = [];
  const businessPhones: string[] = [];
  const businessEmails: string[] = [];
  const hoursRaw: string[] = [];
  const ogSiteName = doc.querySelector('meta[property="og:site_name"]')?.getAttribute('content');
  if (ogSiteName !== undefined && ogSiteName !== null && normalizeText(ogSiteName) !== '') {
    businessNames.push(normalizeText(ogSiteName));
  }
  doc.querySelectorAll('[itemprop="name"]').forEach((element) => {
    const text = textOf(element);
    if (text !== '') {
      businessNames.push(text);
    }
  });
  for (const node of jsonLdNodes) {
    const types = typeNames(node['@type']);
    if (!types.some((type) => /(business|store|restaurant|organization)$/i.test(type))) {
      continue;
    }
    if (typeof node['name'] === 'string' && normalizeText(node['name']) !== '') {
      businessNames.push(normalizeText(node['name']));
    }
    const address = formatAddress(node['address']);
    if (address !== null) {
      businessAddresses.push(address);
    }
    for (const key of ['telephone', 'email']) {
      const value = node[key];
      const values = Array.isArray(value) ? value : [value];
      for (const entry of values) {
        if (typeof entry !== 'string' || entry.trim() === '') {
          continue;
        }
        if (key === 'telephone' && isUsablePhone(entry)) {
          businessPhones.push(entry.trim());
        }
        if (key === 'email' && entry.includes('@')) {
          businessEmails.push(entry.trim().toLowerCase());
        }
      }
    }
    const legacyHours = node['openingHours'];
    for (const entry of Array.isArray(legacyHours) ? legacyHours : [legacyHours]) {
      if (typeof entry === 'string' && normalizeText(entry) !== '') {
        hoursRaw.push(normalizeText(entry));
      }
    }
    const specs = node['openingHoursSpecification'];
    for (const spec of Array.isArray(specs) ? specs : [specs]) {
      if (!isRecord(spec)) {
        continue;
      }
      const days = Array.isArray(spec['dayOfWeek']) ? spec['dayOfWeek'] : [spec['dayOfWeek']];
      const dayText = days.filter((day): day is string => typeof day === 'string').join(', ');
      const opens = typeof spec['opens'] === 'string' ? spec['opens'] : '';
      const closes = typeof spec['closes'] === 'string' ? spec['closes'] : '';
      if (dayText !== '' || opens !== '' || closes !== '') {
        hoursRaw.push(normalizeText(`${dayText} ${opens}-${closes}`));
      }
    }
  }
  doc.querySelectorAll('address').forEach((element) => {
    const text = textOf(element);
    if (text !== '') {
      businessAddresses.push(text);
    }
  });
  doc.querySelectorAll('[itemprop="address"]').forEach((element) => {
    const text = textOf(element);
    if (text !== '') {
      businessAddresses.push(text);
    }
  });

  const mapsLinks: string[] = [];
  const telLinks: string[] = [];
  const whatsappLinks: string[] = [];
  for (const link of links) {
    if (isTel(link.href)) {
      telLinks.push(link.href);
      const payload = link.href.replace(/^tel:/i, '').split(';')[0] ?? '';
      if (isUsablePhone(payload)) {
        businessPhones.push(payload.trim());
      }
    }
    if (isMailto(link.href)) {
      const payload = link.href.replace(/^mailto:/i, '').split('?')[0] ?? '';
      if (payload.includes('@')) {
        businessEmails.push(payload.trim().toLowerCase());
      }
    }
    if (isMaps(link.href)) {
      mapsLinks.push(link.href);
    }
    if (isWhatsapp(link.href)) {
      whatsappLinks.push(link.href);
    }
  }
  const footerText = normalizeText(doc.querySelector('footer')?.textContent ?? '');
  for (const match of `${footerText} ${businessAddresses.join(' ')}`.match(/\+?\d[\d\s().-]{5,}\d/g) ?? []) {
    if (isUsablePhone(match)) {
      businessPhones.push(normalizeText(match));
    }
  }
  for (const match of bodyText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) ?? []) {
    businessEmails.push(match.toLowerCase());
  }

  const business: BrowserBusinessEvidence = {
    names: unique(businessNames),
    addresses: unique(businessAddresses),
    phones: unique(businessPhones),
    emails: unique(businessEmails),
    hoursRaw: unique(hoursRaw),
    mapsLinks: unique(mapsLinks),
    telLinks: unique(telLinks),
    whatsappLinks: unique(whatsappLinks),
  };

  const ctaPrimary = /(^|[\s_-])(primary|main-cta|cta-primary|btn-primary|button-primary)([\s_-]|$)/i;
  const ctaText = /(book|buy|order|quote|call|contact|get started|sign up|subscribe|request|schedule|download|shop|enquire|inquire)/i;
  const ctas: BrowserCtaMeasurement[] = [];
  doc.querySelectorAll<HTMLElement>('a[href], button, [role="button"], input[type="submit"], input[type="button"]').forEach((element) => {
    const tag = element.tagName.toLowerCase();
    const text = normalizeText(element.innerText || element.textContent || element.getAttribute('value') || element.getAttribute('aria-label') || '');
    const marker = `${element.id} ${element.className}`;
    const inputType = tag === 'input' ? (element.getAttribute('type') ?? '').toLowerCase() : '';
    const candidate = tag === 'button'
      || inputType === 'submit'
      || element.getAttribute('role') === 'button'
      || ctaPrimary.test(marker)
      || /(^|[\s_-])(cta|btn|button)([\s_-]|$)/i.test(marker)
      || ctaText.test(text);
    if (!candidate || (text === '' && element.getAttribute('aria-label') === null)) {
      return;
    }
    const rect = rectOf(element);
    ctas.push({
      selector: selectorFor(element),
      text,
      href: tag === 'a' ? element.getAttribute('href') : null,
      primary: element.getAttribute('data-primary') === 'true' || ctaPrimary.test(marker),
      visible: isVisible(element),
      inViewport: intersectsViewport(rect),
      rect,
    });
  });

  const interactiveElements: BrowserInteractiveMeasurement[] = [];
  doc.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, [role="button"], [onclick], [tabindex]').forEach((element) => {
    if (element.tagName.toLowerCase() === 'input') {
      const type = (element.getAttribute('type') ?? 'text').toLowerCase();
      if (['hidden', 'submit', 'button', 'reset', 'image'].includes(type)) {
        return;
      }
    }
    if (interactiveElements.length >= maxInteractive) {
      return;
    }
    const rect = rectOf(element);
    interactiveElements.push({
      selector: selectorFor(element),
      tag: element.tagName.toLowerCase(),
      role: element.getAttribute('role'),
      text: normalizeText(element.innerText || element.textContent || element.getAttribute('aria-label') || ''),
      href: element.getAttribute('href'),
      visible: isVisible(element),
      disabled: element.getAttribute('disabled') !== null || element.getAttribute('aria-disabled') === 'true',
      rect,
    });
  });

  const overlaps: BrowserOverlapEvidence[] = [];
  const measurable = interactiveElements.filter((element) => element.visible && element.rect.width > 0 && element.rect.height > 0);
  for (let a = 0; a < measurable.length && overlaps.length < maxOverlaps; a += 1) {
    for (let b = a + 1; b < measurable.length && overlaps.length < maxOverlaps; b += 1) {
      const first = measurable[a]!;
      const second = measurable[b]!;
      const ratio = overlapRatio(first.rect, second.rect);
      if (ratio >= 0.5) {
        overlaps.push({ selectorA: first.selector, selectorB: second.selector, ratio: Math.round(ratio * 1000) / 1000 });
      }
    }
  }

  const mainRect = mainContent.rect;
  function coversMain(rect: { x: number; y: number; width: number; height: number }): boolean {
    if (mainRect === null || mainRect.width * mainRect.height <= 0) {
      return false;
    }
    return intersectionArea(rect, mainRect) / (mainRect.width * mainRect.height) >= 0.5;
  }

  function hasDismissControl(element: Element): boolean {
    const close = element.querySelector('button, [role="button"], a[href]');
    if (close === null) {
      return false;
    }
    const text = normalizeText(close.textContent ?? '').toLowerCase();
    const label = normalizeText(close.getAttribute('aria-label') ?? '').toLowerCase();
    return /close|dismiss|reject|decline|no thanks|×|✕/.test(`${text} ${label}`);
  }

  const popupCandidates = doc.querySelectorAll(
    '[role="dialog"], [aria-modal="true"], dialog[open], [id*="cookie"], [class*="cookie"], [id*="consent"], [class*="consent"], [id*="modal"], [class*="modal"], [class*="popup"], [class*="newsletter"]',
  );
  const popups: BrowserPopupEvidence[] = [];
  const popupElements = new Set<Element>();
  popupCandidates.forEach((element) => {
    if (popups.length >= 10 || !isVisible(element)) {
      return;
    }
    const rect = rectOf(element);
    if (rect.width < 40 || rect.height < 20) {
      return;
    }
    const marker = `${element.id} ${element.className} ${element.getAttribute('role') ?? ''}`.toLowerCase();
    const kind = /cookie|consent/.test(marker)
      ? 'cookie'
      : /modal|dialog/.test(marker)
        ? 'modal'
        : /promo|newsletter|popup/.test(marker)
          ? 'promo'
          : 'other';
    popupElements.add(element);
    popups.push({
      selector: selectorFor(element),
      kind,
      visible: true,
      rect,
      coversPrimaryContent: coversMain(rect),
      dismissible: hasDismissControl(element),
    });
  });

  const stickyElements: BrowserStickyEvidence[] = [];
  doc.querySelectorAll('header, footer, nav, aside, [class*="sticky"], [class*="fixed"], [class*="cookie"], [style*="position: fixed"], [style*="position: sticky"]').forEach((element) => {
    if (stickyElements.length >= 20 || popupElements.has(element)) {
      return;
    }
    const style = win.getComputedStyle(element);
    if (style.position !== 'fixed' && style.position !== 'sticky') {
      return;
    }
    const rect = rectOf(element);
    if (rect.width < 20 || rect.height < 10) {
      return;
    }
    const tag = element.tagName.toLowerCase();
    const marker = `${element.id} ${element.className}`.toLowerCase();
    const kind = tag === 'header'
      ? 'header'
      : tag === 'footer'
        ? 'footer'
        : /cta|sticky-cta/.test(marker)
          ? 'sticky-cta'
          : 'other';
    const coversContent = coversMain(rect);
    const stickyControls = Array.from(doc.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, [role="button"]'))
      .filter((control) => control !== element && !element.contains(control) && isVisible(control));
    const coversControls = stickyControls.some((control) => overlapRatio(rect, rectOf(control)) >= 0.25);
    stickyElements.push({
      selector: selectorFor(element),
      kind,
      position: style.position === 'sticky' ? 'sticky' : 'fixed',
      visible: isVisible(element),
      rect,
      heightPx: Math.round(rect.height),
      coversContent,
      coversControls,
    });
  });

  function labelTextFor(element: Element, id: string): string | null {
    if (id !== '') {
      const label = doc.querySelector(`label[for="${id.replace(/([^\w-])/g, '\\$1')}"]`);
      if (label !== null) {
        const text = textOf(label);
        if (text !== '') {
          return text;
        }
      }
    }
    const wrapping = element.closest('label');
    if (wrapping !== null) {
      const text = textOf(wrapping);
      if (text !== '') {
        return text;
      }
    }
    return null;
  }

  const privacyLink = Array.from(doc.querySelectorAll<HTMLAnchorElement>('a[href]')).some((anchor) => {
    const text = normalizeText(anchor.textContent ?? '').toLowerCase();
    const href = (anchor.getAttribute('href') ?? '').toLowerCase();
    return /privacy|datenschutz|confidentialite|privacidad/.test(`${text} ${href}`);
  });

  const forms: BrowserFormMeasurement[] = [];
  doc.querySelectorAll('form').forEach((form) => {
    const rect = rectOf(form);
    const fields: BrowserFormFieldMeasurement[] = [];
    form.querySelectorAll('input, select, textarea').forEach((field) => {
      const tag = field.tagName.toLowerCase();
      const type = tag === 'input' ? (field.getAttribute('type') ?? 'text').toLowerCase() : tag;
      if (['hidden', 'submit', 'button', 'reset', 'image'].includes(type)) {
        return;
      }
      const id = field.getAttribute('id') ?? '';
      const label = labelTextFor(field, id);
      const ariaLabel = normalizeText(field.getAttribute('aria-label') ?? '') || null;
      const ariaLabelledBy = normalizeText(field.getAttribute('aria-labelledby') ?? '') || null;
      let resolvedLabelledBy: string | null = null;
      if (ariaLabelledBy !== null) {
        const text = ariaLabelledBy
          .split(/\s+/)
          .map((targetId) => {
            const target = doc.getElementById(targetId);
            return target === null ? '' : textOf(target);
          })
          .filter((entry) => entry !== '')
          .join(' ');
        resolvedLabelledBy = text === '' ? null : normalizeText(text);
      }
      const required = field.getAttribute('required') !== null;
      fields.push({
        name: field.getAttribute('name') || null,
        id: id === '' ? null : id,
        type,
        label,
        ariaLabel,
        ariaLabelledBy,
        accessibleName: label ?? ariaLabel ?? resolvedLabelledBy,
        placeholder: normalizeText(field.getAttribute('placeholder') ?? '') || null,
        required,
        ariaRequired: field.getAttribute('aria-required') === 'true',
        visible: isVisible(field),
        rect: rectOf(field),
      });
    });

    const submit = form.querySelector<HTMLElement>('button[type="submit"], button:not([type]), input[type="submit"], input[type="image"]');
    let submitButton: BrowserSubmitMeasurement | null = null;
    if (submit !== null) {
      submitButton = {
        selector: selectorFor(submit),
        text: normalizeText(submit.innerText || submit.textContent || submit.getAttribute('value') || submit.getAttribute('aria-label') || ''),
        visible: isVisible(submit),
        disabled: submit.getAttribute('disabled') !== null,
        rect: rectOf(submit),
      };
    }

    const action = (form.getAttribute('action') ?? '').toLowerCase();
    const formText = normalizeText(form.textContent ?? '').toLowerCase();
    const types = new Set(fields.map((field) => field.type));
    const names = fields.map((field) => `${field.name ?? ''} ${field.id ?? ''}`.toLowerCase()).join(' ');
    const purpose: BrowserFormMeasurement['purpose'] = types.has('search')
      ? 'search'
      : types.has('password')
        ? 'login'
        : action.includes('checkout') || formText.includes('payment')
          ? 'checkout'
          : action.includes('contact') || names.includes('message') || types.has('textarea')
            ? 'contact'
            : types.has('email') && /newsletter|subscribe/.test(formText)
              ? 'newsletter'
              : 'other';
    forms.push({
      selector: selectorFor(form),
      purpose,
      visible: isVisible(form),
      rect,
      fields,
      submitButton,
      privacyPolicyLinkPresent: privacyLink,
    });
  });

  const images: BrowserImageMeasurement[] = [];
  doc.querySelectorAll<HTMLImageElement>('img').forEach((image) => {
    const alt = image.getAttribute('alt');
    const rect = rectOf(image);
    images.push({
      src: image.getAttribute('src') ?? '',
      currentSrc: image.currentSrc || image.src || '',
      alt: alt === null ? null : normalizeText(alt),
      role: image.getAttribute('role'),
      loading: image.getAttribute('loading'),
      visible: isVisible(image),
      rect,
      naturalWidth: image.naturalWidth,
      naturalHeight: image.naturalHeight,
      renderedWidth: Math.round(rect.width * 100) / 100,
      renderedHeight: Math.round(rect.height * 100) / 100,
      complete: image.complete,
      loaded: image.complete && image.naturalWidth > 0,
    });
  });

  const consentSelectors = [
    '#onetrust-banner-sdk',
    '#CybotCookiebotDialog',
    '.cc-window',
    '.cookie-banner',
    '[id*="cookie"]',
    '[class*="cookie"]',
    '[id*="consent"]',
    '[class*="consent"]',
    '[aria-label*="cookie"]',
    '[role="dialog"]',
  ].join(', ');
  const consentCandidates = Array.from(doc.querySelectorAll(consentSelectors)).filter((element) => isVisible(element));
  let consentElement: Element | null = null;
  for (const element of consentCandidates) {
    const hasControl = element.querySelector('button, [role="button"], a[href]') !== null;
    const marker = `${element.id} ${element.className} ${element.getAttribute('aria-label') ?? ''}`.toLowerCase();
    if (hasControl || /cookie|consent/.test(marker)) {
      consentElement = element;
      break;
    }
  }
  const indicators: string[] = [];
  const consentControls: BrowserConsentControl[] = [];
  let consentRect: ReturnType<typeof rectOf> | null = null;
  if (consentElement !== null) {
    const marker = `${consentElement.id} ${consentElement.className}`.trim();
    if (marker !== '') {
      indicators.push(marker);
    }
    const heading = consentElement.querySelector('h1, h2, h3, [role="heading"]');
    if (heading !== null) {
      const text = textOf(heading);
      if (text !== '') {
        indicators.push(text.slice(0, 160));
      }
    }
    const controlElements = consentElement.querySelectorAll<HTMLElement>('button, [role="button"], a[href]');
    controlElements.forEach((control) => {
      const text = normalizeText(control.innerText || control.textContent || control.getAttribute('aria-label') || '');
      const kind = /accept|agree|allow|ok|got it/i.test(text)
        ? 'accept'
        : /reject|decline|deny|no thanks/i.test(text)
          ? 'reject'
          : /settings|preferences|manage|customize/i.test(text)
            ? 'settings'
            : 'other';
      consentControls.push({ selector: selectorFor(control), text, kind, visible: isVisible(control) });
    });
    consentRect = rectOf(consentElement);
  }
  const consent: BrowserConsentEvidence = {
    detected: consentElement !== null,
    recorded: 'unknown',
    indicators: unique(indicators),
    controls: consentControls,
    rect: consentRect,
    coversContent: consentRect === null ? null : coversMain(consentRect),
  };

  function numeric(value: unknown, allowZero: boolean): number | null {
    return typeof value === 'number' && Number.isFinite(value) && (allowZero || value > 0) ? value : null;
  }

  function redactResourceUrl(raw: string): string {
    try {
      const url = new URL(raw);
      url.username = '';
      url.password = '';
      url.hash = '';
      const sensitive = /^(token|access_token|id_token|key|api_key|apikey|password|pass|auth|authorization|session|sid|email|e-mail|phone|tel|name|address|card|ssn|secret)$/i;
      url.searchParams.forEach((_value, key) => {
        if (sensitive.test(key)) {
          url.searchParams.set(key, '[redacted]');
        }
      });
      return url.toString();
    } catch {
      return raw.split('?')[0] ?? raw;
    }
  }

  function resourceTypeOf(initiator: string): BrowserResourceTiming['type'] {
    const value = initiator.toLowerCase();
    if (value === 'script') return 'script';
    if (value === 'css' || value === 'link') return 'stylesheet';
    if (value === 'img' || value === 'image' || value === 'imageset') return 'image';
    if (value === 'font') return 'font';
    if (value === 'audio' || value === 'video' || value === 'track') return 'media';
    if (value === 'navigation') return 'document';
    return 'other';
  }

  let navigation: BrowserPerformanceEvidence['navigation'] = null;
  const paint: BrowserPerformanceEvidence['paint'] = { firstPaintMs: null, firstContentfulPaintMs: null };
  const resources: BrowserResourceTiming[] = [];
  let resourceCount = 0;
  let resourcesTruncated = false;
  const performanceApi = typeof win.performance?.getEntriesByType === 'function';
  if (!performanceApi) {
    limitations.push({
      code: 'resource-timing-unavailable',
      message: 'The Performance API is unavailable, so navigation and resource timings could not be measured.',
    });
  } else {
    const navEntry = win.performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    if (navEntry !== undefined) {
      navigation = {
        ttfbMs: numeric(navEntry.responseStart, true),
        domContentLoadedMs: numeric(navEntry.domContentLoadedEventEnd, true),
        loadEventMs: numeric(navEntry.loadEventEnd, true),
        durationMs: numeric(navEntry.duration, true),
        transferSizeBytes: numeric(navEntry.transferSize, false),
        encodedBodySizeBytes: numeric(navEntry.encodedBodySize, false),
        decodedBodySizeBytes: numeric(navEntry.decodedBodySize, false),
      };
    }
    const paintEntries = win.performance.getEntriesByType('paint');
    for (const entry of paintEntries) {
      if (entry.name === 'first-paint') {
        paint.firstPaintMs = numeric(entry.startTime, true);
      }
      if (entry.name === 'first-contentful-paint') {
        paint.firstContentfulPaintMs = numeric(entry.startTime, true);
      }
    }
    const resourceEntries = win.performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    resourceCount = resourceEntries.length;
    for (const entry of resourceEntries) {
      if (resources.length >= maxResources) {
        resourcesTruncated = true;
        break;
      }
      const resourceUrl = resolveUrl(entry.name);
      resources.push({
        url: redactResourceUrl(entry.name),
        type: resourceTypeOf(entry.initiatorType),
        initiatorType: entry.initiatorType,
        startTimeMs: numeric(entry.startTime, true),
        durationMs: numeric(entry.duration, true),
        transferSizeBytes: numeric(entry.transferSize, false),
        encodedBodySizeBytes: numeric(entry.encodedBodySize, false),
        decodedBodySizeBytes: numeric(entry.decodedBodySize, false),
        thirdParty: resourceUrl !== undefined
          && resourceUrl.hostname.toLowerCase() !== win.location.hostname.toLowerCase(),
      });
    }
    if (resourcesTruncated) {
      limitations.push({
        code: 'resource-timing-truncated',
        message: `Resource timing entries were truncated at ${maxResources} records.`,
      });
    }
  }

  const performanceEvidence: BrowserPerformanceEvidence = {
    navigation,
    paint,
    resources,
    resourceCount,
    resourcesTruncated,
  };

  return {
    provenance: {
      source: 'browser-dom',
      url: win.location.href,
      viewport: viewport.name,
      capturedAt: new Date().toISOString(),
      userAgent: win.navigator.userAgent,
    },
    viewport,
    url: win.location.href,
    title: doc.title,
    renderedHtml: renderedHtmlTruncated ? renderedHtmlRaw.slice(0, maxHtmlChars) : renderedHtmlRaw,
    renderedHtmlTruncated,
    meta: {
      language: doc.documentElement.getAttribute('lang'),
      viewport: doc.querySelector('meta[name="viewport"]')?.getAttribute('content') ?? null,
      title: doc.title,
    },
    document: {
      scrollWidth,
      clientWidth,
      scrollHeight: Math.max(documentElement.scrollHeight, body?.scrollHeight ?? 0),
      clientHeight: Math.max(documentElement.clientHeight, viewport.height),
      horizontalOverflowPx,
    },
    mainContent,
    bodyText,
    headings,
    links,
    business,
    structuredData,
    ctas,
    interactiveElements,
    overlaps,
    popups,
    stickyElements,
    forms,
    images,
    consent,
    performance: performanceEvidence,
    limitations,
  };
}
