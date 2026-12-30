/** The same source builds for Chrome and Firefox. Only these few points differ at run time. */
export const isFirefox = typeof location !== 'undefined' && location.protocol === 'moz-extension:';

/** Added to links to yoginetwork.in so visits from each browser can be told apart. */
export const UTM_SOURCE = isFirefox ? 'firefox-extension' : 'chrome-extension';

export const CONSENT_DECLINED = 'PageSpeed needs your permission to send this page’s address. Nothing was sent.';

/**
 * Firefox asks before an extension sends browsing data. Must be called directly from a click.
 * Chrome has no such prompt: the button and its privacy note are the consent there.
 */
export async function requestPageAddressConsent(firefox = isFirefox): Promise<boolean> {
  if (!firefox) return true;
  const request = { data_collection: ['browsingActivity'] } as unknown as chrome.permissions.Permissions;
  return chrome.permissions.request(request);
}

/** Firefox names a missing permission when it protects a page, such as addons.mozilla.org. */
export function explainAuditError(message: string): string {
  return /missing host permission/i.test(message)
    ? 'Firefox does not let extensions read this page. If it is an ordinary website, reload it and open the auditor again.'
    : message;
}
