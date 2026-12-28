import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getTechnicalSeoData } from '../input.js';
import { isBlank } from '../helpers.js';
import { MANUAL_NOTE, attributeEvidence, metricEvidence, referenceEvidence, textEvidence } from '../evidence.js';

function isDecorative(image: { decorative?: boolean | null; role?: string | null }): boolean {
  if (image.decorative === true) {
    return true;
  }
  const role = (image.role ?? '').trim().toLowerCase();
  return role === 'presentation' || role === 'none';
}

/** Rule 40: images without a usable alt attribute (decorative images excluded). */
export const missingImageAltRule: AuditRule = {
  id: 'technical-seo.missing-image-alt',
  title: 'Missing image alt attribute',
  description: 'Informative images need alt text; decorative images are excluded.',
  category: 'technical-seo',
  defaultSeverity: 'medium',
  tags: ['technical-seo', 'images', 'accessibility'],
  evaluate(context) {
    const data = getTechnicalSeoData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      if (page.images === undefined || page.images === null) {
        continue;
      }
      page.images.forEach((image, index) => {
        if (image.alt === undefined) {
          return;
        }
        if (isDecorative(image)) {
          return;
        }
        if (image.alt !== null && !isBlank(image.alt)) {
          return;
        }
        findings.push({
          title: image.alt === null ? 'Image has no alt attribute' : 'Image has an empty alt attribute',
          description: `An image on ${page.url} (${image.src}) is not marked decorative but has no usable alt text.`,
          key: `${page.url}#image-${index + 1}`,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            attributeEvidence('Image source', image.src),
            textEvidence('alt attribute', image.alt === null ? '(missing)' : '(empty)'),
          ],
          recommendation: `Add descriptive alt text, or mark the image as decorative (alt="" plus role="presentation"). ${MANUAL_NOTE}`,
        });
      });
    }
    return findings;
  },
};

/** Rule 41: images that failed to load. */
export const brokenImagesRule: AuditRule = {
  id: 'technical-seo.broken-images',
  title: 'Broken images',
  description: 'Images must load successfully.',
  category: 'technical-seo',
  defaultSeverity: 'medium',
  tags: ['technical-seo', 'images'],
  evaluate(context) {
    const data = getTechnicalSeoData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      if (page.images === undefined || page.images === null) {
        continue;
      }
      page.images.forEach((image, index) => {
        const check = image.check;
        if (check === undefined || check === null) {
          return;
        }
        const broken = check.status === 'broken'
          || (check.statusCode !== undefined && check.statusCode !== null && check.statusCode >= 400);
        if (!broken) {
          return;
        }
        findings.push({
          title: 'Image failed to load',
          description: `The image ${check.url ?? image.src} on ${page.url} could not be loaded.`,
          key: `${page.url}#image-broken-${index + 1}`,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            attributeEvidence('Image source', image.src),
            ...(check.statusCode !== undefined && check.statusCode !== null
              ? [metricEvidence('HTTP status', String(check.statusCode))]
              : []),
          ],
          recommendation: `Fix or replace the image file. ${MANUAL_NOTE}`,
        });
      });
    }
    return findings;
  },
};
