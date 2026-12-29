/**
 * Runs inside the audited tab via chrome.scripting.executeScript, so it must be self-contained.
 * It draws temporary outline boxes in an overlay layer above the page and scrolls to the first
 * match. Page elements, styles and content are never changed; the overlay removes itself.
 * Returns how many elements were outlined.
 */
export function highlightInPage(selectors: string[], imageSources: string[]): number {
  const LAYER_ID = '__yogi-auditor-highlight__';
  document.getElementById(LAYER_ID)?.remove();

  const found = new Set<Element>();
  for (const selector of selectors) {
    try { document.querySelectorAll(selector).forEach((element) => found.add(element)); } catch { /* invalid selector */ }
  }
  if (imageSources.length > 0) {
    const wanted = new Set(imageSources);
    document.querySelectorAll('img').forEach((image) => {
      if (wanted.has(image.currentSrc) || wanted.has(image.src) || wanted.has(image.getAttribute('src') ?? '')) found.add(image);
    });
  }
  const elements = [...found].filter((element) => {
    const rect = element.getBoundingClientRect();
    return rect.width > 0 || rect.height > 0;
  }).slice(0, 50);
  if (elements.length === 0) return 0;

  const layer = document.createElement('div');
  layer.id = LAYER_ID;
  layer.setAttribute('aria-hidden', 'true');
  layer.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;z-index:2147483647;pointer-events:none;';
  for (const element of elements) {
    const rect = element.getBoundingClientRect();
    const box = document.createElement('div');
    box.style.cssText = [
      'position:absolute', 'box-sizing:border-box', 'pointer-events:none',
      `left:${rect.left + window.scrollX - 3}px`, `top:${rect.top + window.scrollY - 3}px`,
      `width:${rect.width + 6}px`, `height:${rect.height + 6}px`,
      'border:3px solid #C2410C', 'border-radius:4px', 'box-shadow:0 0 0 3px rgba(255,255,255,.85)',
    ].join(';');
    layer.appendChild(box);
  }
  document.documentElement.appendChild(layer);
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  elements[0]!.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
  window.setTimeout(() => layer.remove(), 6000);
  return elements.length;
}
