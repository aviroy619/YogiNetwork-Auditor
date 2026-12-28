import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import type { MediaEvidence } from '../types.js';
import { getAccessibilityData } from '../input.js';
import {
  MANUAL_NOTE,
  attributeEvidence,
  referenceEvidence,
  stateMetadata,
  textEvidence,
} from '../evidence.js';

function mediaEvidence(media: MediaEvidence): ReturnType<typeof attributeEvidence>[] {
  return [
    ...(media.selector !== undefined && media.selector !== null
      ? [attributeEvidence('Media selector', media.selector)]
      : []),
    textEvidence('Media type', media.kind),
  ];
}

/** Rule 22: missing captions where captions are applicable. */
export const missingCaptionsRule: AuditRule = {
  id: 'accessibility.missing-media-captions',
  title: 'Missing media captions',
  description: 'Prerecorded audio/video with speech needs captions.',
  category: 'accessibility',
  defaultSeverity: 'medium',
  tags: ['accessibility', 'media', 'wcag-1.2.2'],
  evaluate(context) {
    const data = getAccessibilityData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      if (page.media === undefined || page.media === null) {
        continue;
      }
      page.media.forEach((media, index) => {
        const hasCaptions = media.hasCaptions;
        if (hasCaptions === undefined || hasCaptions === null || hasCaptions === true) {
          return;
        }
        if (media.applicableCaptions === false) {
          return;
        }
        const confirmed = media.applicableCaptions === true;
        findings.push({
          title: confirmed ? 'Media has no captions' : 'Media captions need manual review',
          description: confirmed
            ? `A ${media.kind} element on ${page.url} contains audible content but has no captions.`
            : `A ${media.kind} element on ${page.url} has no captions; whether captions are required was not determined and needs manual review.`,
          severity: confirmed ? 'medium' : 'low',
          classification: confirmed ? 'confirmed' : 'heuristic',
          confidence: confirmed ? 'high' : 'medium',
          key: `${page.url}#captions-${index + 1}`,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            referenceEvidence('WCAG reference', 'WCAG 1.2.2'),
            textEvidence('Measurement source', 'media observation'),
            ...mediaEvidence(media),
            textEvidence('Captions', 'missing'),
            textEvidence('Captions applicable', media.applicableCaptions === true ? 'yes' : 'not determined'),
          ],
          recommendation: `Add captions for audible content. ${MANUAL_NOTE}`,
          metadata: stateMetadata(confirmed ? 'confirmed' : 'manual-review', { wcag: ['1.2.2'] }),
        });
      });
    }
    return findings;
  },
};

/** Rule 23: automatically playing audio without controls. */
export const autoplayAudioRule: AuditRule = {
  id: 'accessibility.autoplay-audio-without-controls',
  title: 'Automatically playing audio without controls',
  description: 'Audio that plays automatically must provide a pause/stop mechanism or be muted.',
  category: 'accessibility',
  defaultSeverity: 'medium',
  tags: ['accessibility', 'media', 'wcag-1.4.2'],
  evaluate(context) {
    const data = getAccessibilityData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      if (page.media === undefined || page.media === null) {
        continue;
      }
      page.media.forEach((media, index) => {
        if (media.kind !== 'audio' || media.autoplay !== true || media.muted === true) {
          return;
        }
        if (media.hasControls === true) {
          return;
        }
        const confirmed = media.hasControls === false;
        findings.push({
          title: confirmed ? 'Audio autoplays without controls' : 'Autoplaying audio needs manual review',
          description: confirmed
            ? `Audio on ${page.url} starts automatically and provides no controls to pause or stop it.`
            : `Audio on ${page.url} starts automatically; control availability was not collected and needs manual review.`,
          severity: confirmed ? 'medium' : 'low',
          classification: confirmed ? 'confirmed' : 'heuristic',
          confidence: confirmed ? 'high' : 'medium',
          key: `${page.url}#autoplay-${index + 1}`,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            referenceEvidence('WCAG reference', 'WCAG 1.4.2'),
            textEvidence('Measurement source', 'media observation'),
            ...mediaEvidence(media),
            textEvidence('Autoplay', 'yes'),
            textEvidence('Controls', media.hasControls === false ? 'missing' : 'not collected'),
          ],
          recommendation: `Provide visible pause/stop controls or start muted. ${MANUAL_NOTE}`,
          metadata: stateMetadata(confirmed ? 'confirmed' : 'manual-review', { wcag: ['1.4.2'] }),
        });
      });
    }
    return findings;
  },
};
