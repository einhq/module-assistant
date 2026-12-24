/**
 * The dates a text gives, however they are written: `2026-10-31`, `31/10/2026`, `31 October 2026`,
 * `October 31st, 2026`, `den 31 oktober`.
 */

/** The languages whose month names are known; a date in digits is read in any. */
const LANGUAGES = ['en-GB', 'en-US', 'sv', 'da', 'nb', 'fi', 'de', 'nl', 'fr', 'es', 'it', 'pt'];
/** Those whose short names are too: in others some are common words. */
const SHORT = new Set(['en-GB', 'en-US', 'sv']);

const two = (value: number): string => String(value).padStart(2, '0');

/** A language's names of the months, as it writes them beside a day, each with its number. */
const monthNames = (language: string, month: 'long' | 'short'): [string, number][] => {
  const format = new Intl.DateTimeFormat(language, { day: 'numeric', month, timeZone: 'UTC' });
  return Array.from({ length: 12 }, (_, i) => {
    const name = format.formatToParts(Date.UTC(2026, i, 1)).find((part) => part.type === 'month')?.value ?? '';
    return [name.toLowerCase().replace('.', ''), i + 1];
  });
};

const MONTHS = new Map(LANGUAGES.flatMap((language) => [...monthNames(language, 'long'), ...(SHORT.has(language) ? monthNames(language, 'short') : [])]));

const GAP = '[^\\S\\n]+';
const MONTH = `(?<!\\p{L})(${[...MONTHS.keys()].sort((a, b) => b.length - a.length).join('|')})(?!\\p{L})\\.?`;
const DAY = '(?<!\\d[.,:]?)(\\d{1,2})';
const YEAR = `(?:,?${GAP}(?:de${GAP})?((?:19|20)\\d\\d)(?!\\d))?`;
const DAY_FIRST = `${DAY}(?:st|nd|rd|th|er|:[ae]|\\.|º)?${GAP}(?:(?:of|de)${GAP})?${MONTH}${YEAR}`;
/** After "in", the number beside a month counts something: "in October 12 bills came". */
const MONTH_FIRST = `(?<!(?<!\\p{L})(?:in|i|during|under)${GAP})${MONTH}${GAP}(\\d{1,2})(?:st|nd|rd|th)?(?!\\d|[.,:]\\d)${YEAR}`;
const WRITTEN = new RegExp(`${DAY_FIRST}|${MONTH_FIRST}`, 'giu');
const YEAR_FIRST = /(?<!\d\.?)(\d{4})([-/.])(\d{1,2})\2(\d{1,2})(?!\d)/g;
const YEAR_LAST = /(?<!\d\.?)(\d{1,2})([-/.])(\d{1,2})\2(\d{4})(?!\d)/g;
/** What stands between two dates that share the year of the last: "1 May to 3 June 2026". */
const JOINED = /^[^.;:|\n\d]{0,12}$/;

/** The day as `YYYY-MM-DD`, or `-MM-DD` without a year; none when there is no such day. */
const dayOf = (year: string | undefined, month: number, day: number): string[] =>
  month >= 1 && month <= 12 && day >= 1 && day <= 31 ? [`${year ?? ''}-${two(month)}-${two(day)}`] : [];

/** The dates with the month's name. */
const writtenIn = (text: string): string[][] => {
  // Lower case, "may" is the verb: no language here writes the month so.
  const matches = [...text.matchAll(WRITTEN)].filter((match) => (match[2] ?? match[4]) !== 'may');
  const dates: string[][] = [];
  let next: { index: number; year?: string } | undefined;
  for (const match of matches.reverse()) {
    const [all, day, after, ownYear, before, dayAfter, yearAfter] = match;
    const joined = next && JOINED.test(text.slice(match.index + all.length, next.index));
    const year: string | undefined = ownYear ?? yearAfter ?? (joined ? next?.year : undefined);
    dates.unshift(dayOf(year, MONTHS.get((after ?? before).toLowerCase()) ?? 0, Number(day ?? dayAfter)));
    next = { index: match.index, year };
  }
  return dates;
};

/**
 * The dates `text` gives, each as often as it gives it. A date is the days it may stand for, one but
 * for `10/11/2026`, which may be two: each as `YYYY-MM-DD`, or as `-MM-DD` when no year is given.
 */
export const datesIn = (text: string): string[][] =>
  [
    ...[...text.matchAll(YEAR_FIRST)].map(([, year, , month, day]) => dayOf(year, Number(month), Number(day))),
    ...[...text.matchAll(YEAR_LAST)].map(([, one, , other, year]) => [...dayOf(year, Number(other), Number(one)), ...dayOf(year, Number(one), Number(other))]),
    ...writtenIn(text),
  ].filter((days) => days.length);
