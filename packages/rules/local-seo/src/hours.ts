import type { DayOfWeek, OpeningHoursPeriod } from './types.js';
import { normalizeText } from './normalize.js';

export const DAY_ORDER: readonly DayOfWeek[] = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
];

const DAY_ALIASES: Readonly<Record<string, DayOfWeek>> = {
  mon: 'monday',
  monday: 'monday',
  tue: 'tuesday',
  tues: 'tuesday',
  tuesday: 'tuesday',
  wed: 'wednesday',
  weds: 'wednesday',
  wednesday: 'wednesday',
  thu: 'thursday',
  thur: 'thursday',
  thurs: 'thursday',
  thursday: 'thursday',
  fri: 'friday',
  friday: 'friday',
  sat: 'saturday',
  saturday: 'saturday',
  sun: 'sunday',
  sunday: 'sunday',
};

export function normalizeDay(value: string): DayOfWeek | undefined {
  return DAY_ALIASES[normalizeText(value).replace(/\s+/g, '')];
}

/** Accepts "9:00", "09:00", "5pm", "5:30 PM" and returns 24h "HH:MM". */
export function normalizeTime(value: string): string | undefined {
  const match = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/.exec(value.trim().toLowerCase());
  if (!match) {
    return undefined;
  }
  let hours = Number.parseInt(match[1] ?? '', 10);
  const minutes = match[2] === undefined ? 0 : Number.parseInt(match[2], 10);
  const meridiem = match[3];
  if (Number.isNaN(hours) || Number.isNaN(minutes) || minutes > 59) {
    return undefined;
  }
  if (meridiem === 'pm' && hours < 12) {
    hours += 12;
  }
  if (meridiem === 'am' && hours === 12) {
    hours = 0;
  }
  if (hours > 23) {
    return undefined;
  }
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export interface NormalizedHoursEntry {
  day: DayOfWeek;
  opens: string;
  closes: string;
}

export function normalizeHoursEntries(
  hours: readonly OpeningHoursPeriod[],
): NormalizedHoursEntry[] {
  const entries: NormalizedHoursEntry[] = [];
  for (const period of hours) {
    const day = normalizeDay(period.day);
    const opens = normalizeTime(period.opens);
    const closes = normalizeTime(period.closes);
    if (day === undefined || opens === undefined || closes === undefined) {
      continue;
    }
    entries.push({ day, opens, closes });
  }
  return entries.sort((a, b) => DAY_ORDER.indexOf(a.day) - DAY_ORDER.indexOf(b.day));
}

/** Canonical hours signature used to compare pages. */
export function normalizeOpeningHours(hours: readonly OpeningHoursPeriod[]): string {
  return normalizeHoursEntries(hours)
    .map((entry) => `${entry.day}=${entry.opens}-${entry.closes}`)
    .join(';');
}

/** Human readable hours for evidence. */
export function describeOpeningHours(hours: readonly OpeningHoursPeriod[]): string {
  const entries = normalizeHoursEntries(hours);
  if (entries.length === 0) {
    return '(none)';
  }
  return entries
    .map((entry) => `${entry.day} ${entry.opens}-${entry.closes}`)
    .join(', ');
}
