import { BROWSER_FIXTURE } from './fixtures.js';

interface RectLike {
  x: number;
  y: number;
  width: number;
  height: number;
}

function parseRect(value: string | null): RectLike {
  const parts = (value ?? '').split(',').map((entry) => Number(entry.trim()));
  const [x = 0, y = 0, width = 0, height = 0] = parts;
  return { x, y, width, height };
}

export function installLayout(): void {
  Object.defineProperty(HTMLElement.prototype, 'getBoundingClientRect', {
    configurable: true,
    value(this: HTMLElement): DOMRect {
      const { x, y, width, height } = parseRect(this.getAttribute('data-rect'));
      return {
        x,
        y,
        width,
        height,
        top: y,
        left: x,
        right: x + width,
        bottom: y + height,
        toJSON: () => ({ x, y, width, height, top: y, left: x, right: x + width, bottom: y + height }),
      } as DOMRect;
    },
  });
}

function installImages(): void {
  const images: [string, number, number][] = [
    ['logo', 120, 40],
    ['hero', 300, 100],
    ['no-alt', 100, 100],
  ];
  for (const [id, width, height] of images) {
    const image = document.getElementById(id) as HTMLImageElement | null;
    if (image === null) {
      continue;
    }
    Object.defineProperties(image, {
      naturalWidth: { configurable: true, value: width },
      naturalHeight: { configurable: true, value: height },
      complete: { configurable: true, value: true },
      currentSrc: { configurable: true, value: image.getAttribute('src') ?? '' },
    });
  }
}

function installPerformance(): void {
  const navigation = {
    responseStart: 120,
    domContentLoadedEventEnd: 300,
    loadEventEnd: 800,
    duration: 850,
    transferSize: 2000,
    encodedBodySize: 1800,
    decodedBodySize: 5000,
  };
  const resources = [
    {
      name: 'https://cdn.example.com/app.js?token=secret&v=1',
      initiatorType: 'script',
      startTime: 20,
      duration: 40,
      transferSize: 500,
      encodedBodySize: 450,
      decodedBodySize: 1000,
    },
    {
      name: 'https://acme.test/style.css',
      initiatorType: 'link',
      startTime: 10,
      duration: 15,
      transferSize: 300,
      encodedBodySize: 280,
      decodedBodySize: 900,
    },
  ];
  Object.defineProperty(window.performance, 'getEntriesByType', {
    configurable: true,
    value: (type: string): PerformanceEntry[] => {
      if (type === 'navigation') {
        return [navigation as unknown as PerformanceEntry];
      }
      if (type === 'paint') {
        return [{ name: 'first-contentful-paint', startTime: 150 } as unknown as PerformanceEntry];
      }
      return resources as unknown as PerformanceEntry[];
    },
  });
}

export function prepareFixture(html = BROWSER_FIXTURE): void {
  // Parse the full document so <html lang>, <head> and <title> survive fixture setup.
  // Assigning a whole document to body.innerHTML drops the html element's attributes.
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  document.documentElement.removeAttribute('lang');
  for (const attribute of Array.from(parsed.documentElement.attributes)) {
    document.documentElement.setAttribute(attribute.name, attribute.value);
  }
  document.head.innerHTML = parsed.head.innerHTML;
  document.body.innerHTML = parsed.body.innerHTML;
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 844 });
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: 390 });
  Object.defineProperty(document.documentElement, 'scrollWidth', { configurable: true, value: 430 });
  Object.defineProperty(document.documentElement, 'clientHeight', { configurable: true, value: 844 });
  Object.defineProperty(document.documentElement, 'scrollHeight', { configurable: true, value: 900 });
  installLayout();
  installImages();
  installPerformance();
}
