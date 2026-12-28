import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import type { PerformanceConfig } from '../config.js';
import { getPerformanceData } from '../input.js';
import {
  MANUAL_NOTE,
  attributeEvidence,
  metricEvidence,
  referenceEvidence,
  textEvidence,
} from '../evidence.js';

/** Rule 12: images far larger than their rendered size (heuristic). */
export function createOversizedImagesRule(config: PerformanceConfig): AuditRule {
  return {
    id: 'performance.oversized-images',
    title: 'Oversized images',
    description: 'Images delivered far above their rendered size waste bandwidth. The ratio accounts for high-DPI screens.',
    category: 'performance',
    defaultSeverity: 'low',
    tags: ['performance', 'images'],
    evaluate(context) {
      const data = getPerformanceData(context);
      if (data === undefined) {
        return [];
      }
      const findings: FindingInput[] = [];
      for (const page of data.pages) {
        if (page.resources === undefined || page.resources === null) {
          continue;
        }
        page.resources.forEach((resource, index) => {
          if (resource.type !== 'image') {
            return;
          }
          const { naturalWidth, naturalHeight, renderedWidth, renderedHeight } = resource;
          if (naturalWidth === undefined || naturalWidth === null
            || naturalHeight === undefined || naturalHeight === null
            || renderedWidth === undefined || renderedWidth === null
            || renderedHeight === undefined || renderedHeight === null) {
            return;
          }
          if (renderedWidth < config.minImageDisplayPx || renderedHeight < config.minImageDisplayPx) {
            return;
          }
          const renderedArea = renderedWidth * renderedHeight;
          const naturalArea = naturalWidth * naturalHeight;
          if (renderedArea <= 0) {
            return;
          }
          const ratio = naturalArea / renderedArea;
          if (ratio < config.imageOversizeAreaRatio) {
            return;
          }
          findings.push({
            title: 'Image is much larger than its rendered size',
            description: `${resource.url} on ${page.url} is ${naturalWidth}x${naturalHeight}px but rendered at ${renderedWidth}x${renderedHeight}px (${ratio.toFixed(1)}x the area).`,
            classification: 'heuristic',
            confidence: 'high',
            key: `${page.url}#oversized-image-${index + 1}`,
            location: page.url,
            evidence: [
              referenceEvidence('Page', page.url),
              attributeEvidence('Image', resource.url),
              metricEvidence('Natural size', `${naturalWidth}x${naturalHeight}`),
              metricEvidence('Rendered size', `${renderedWidth}x${renderedHeight}`),
              metricEvidence('Area ratio', `${ratio.toFixed(1)}x`),
              metricEvidence('Configured ratio', `${config.imageOversizeAreaRatio}x`),
            ],
            recommendation: `Serve an appropriately sized image (srcset/sizes). ${MANUAL_NOTE}`,
          });
        });
      }
      return findings;
    },
  };
}

/** Rule 13: images without width/height attributes (CLS risk). */
export const missingImageDimensionsRule: AuditRule = {
  id: 'performance.missing-image-dimensions',
  title: 'Missing image dimensions',
  description: 'Images without width/height attributes can cause layout shifts.',
  category: 'performance',
  defaultSeverity: 'low',
  tags: ['performance', 'images', 'cls'],
  evaluate(context) {
    const data = getPerformanceData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      if (page.resources === undefined || page.resources === null) {
        continue;
      }
      page.resources.forEach((resource, index) => {
        if (resource.type !== 'image') {
          return;
        }
        const widthKnown = resource.hasWidthAttribute;
        const heightKnown = resource.hasHeightAttribute;
        if (widthKnown === undefined || widthKnown === null) {
          return;
        }
        if (heightKnown === undefined || heightKnown === null) {
          return;
        }
        if (widthKnown && heightKnown) {
          return;
        }
        findings.push({
          title: 'Image has no explicit width/height attributes',
          description: `${resource.url} on ${page.url} is missing ${[
            widthKnown ? '' : 'width',
            heightKnown ? '' : 'height',
          ].filter(Boolean).join(' and ')} attributes, so the browser cannot reserve layout space.`,
          confidence: 'high',
          key: `${page.url}#image-dimensions-${index + 1}`,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            attributeEvidence('Image', resource.url),
            textEvidence('width attribute', widthKnown ? 'present' : 'missing'),
            textEvidence('height attribute', heightKnown ? 'present' : 'missing'),
          ],
          recommendation: `Set intrinsic width and height (or aspect-ratio) on images. ${MANUAL_NOTE}`,
        });
      });
    }
    return findings;
  },
};
