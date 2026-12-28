const EMAIL_PATTERN = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const PHONE_PATTERN = /(?:\+\d[\d\s().-]{7,}\d)|\b\d{10,15}\b/g;

export interface RedactionResult {
  /** Redacted text that is safe to store in findings. */
  text: string;
  emails: number;
  phones: number;
}

/** Redacts emails and phone-like values; raw values never leave this function. */
export function redactSensitive(text: string): RedactionResult {
  let emails = 0;
  let phones = 0;
  const redacted = text
    .replace(EMAIL_PATTERN, () => {
      emails += 1;
      return '[redacted-email]';
    })
    .replace(PHONE_PATTERN, () => {
      phones += 1;
      return '[redacted-number]';
    });
  return { text: redacted, emails, phones };
}

export function redactUrl(url: string): string {
  return redactSensitive(url).text;
}

/** Decodes percent-encoding so encoded emails/phones can be detected. */
export function decodeSafely(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
