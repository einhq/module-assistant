import { assertEquals } from '@std/assert';
import { datesIn } from '@assistant/dates';

Deno.test('a date is the same day however it is written', () => {
  const written = ['2026-10-31', '31/10/2026', '10/31/2026', '31.10.2026', '31 October 2026', '31st of October, 2026', 'October 31, 2026', 'Oct 31st 2026'];
  const elsewhere = ['den 31 oktober 2026', '31 okt. 2026', '31. Oktober 2026', '31 de octubre de 2026', '31. lokakuuta 2026'];
  for (const date of [...written, ...elsewhere]) assertEquals(datesIn(`It expires ${date}.`), [['2026-10-31']], date);
});

Deno.test('a date without a year is that day of any, and one whose day and month may change places is both', () => {
  assertEquals(datesIn('On 3 May, and den 4 maj.'), [['-05-03'], ['-05-04']]);
  assertEquals(datesIn('10/11/2026'), [['2026-11-10', '2026-10-11']]);
});

Deno.test('of dates joined, those without a year have that of the last', () => {
  assertEquals(datesIn('Between 1 September and 31 October 2025.'), [['2025-09-01'], ['2025-10-31']]);
  assertEquals(datesIn('3 May, 4 June and 5 July 2025'), [['2025-05-03'], ['2025-06-04'], ['2025-07-05']]);
  assertEquals(datesIn('It ends on 31 October. The letter is from 3 May 2025.'), [['-10-31'], ['2025-05-03']]);
});

Deno.test('both ends of a period are dates, whatever stands between them', () => {
  const ends = [['2025-11-01'], ['2026-10-31']];
  for (const period of ['2025-11-01/2026-10-31', '2025-11-01 - 2026-10-31', '1 November 2025-31 October 2026']) assertEquals(datesIn(period), ends, period);
  assertEquals(datesIn('13/11/2025-31/10/2026'), [['2025-11-13'], ['2026-10-31']]);
  assertEquals(datesIn('1-31 October 2026'), [['2026-10-31']]);
});

Deno.test('a date may lead a line, before a colon', () => {
  assertEquals(datesIn('- October 31: the policy expires\n- 3 maj: besiktning'), [['-10-31'], ['-05-03']]);
});

Deno.test('a month, a number and a word that begins like a month are no date', () => {
  assertEquals(datesIn('In October 2026, 12 marked bills, 31.10 kr, 45/99/2026, version 1.2.3, at 14:30 May came.'), []);
  assertEquals(datesIn('The other 5 may have expired. In October 12 bills came. Policy no. 5\n\nMay is over.'), []);
});
