import { assertEquals } from '@std/assert';
import { filesOfFigures, unheldFigures } from '@assistant/figures';

const NOTICE = "Your home insurance renews on 12 April 2026.\nLast year's premium\n£412.80\nThis year's premium\n£448.20\nMonthly Direct Debit from April 2026\n£37.35";

Deno.test('a figure no text holds is named as the answer writes it; one that is there is not', () => {
  assertEquals(unheldFigures('The excess is **£250**. The premium was £412.80, now £448.20, from 12 April 2026.', [NOTICE]), ['£250']);
  assertEquals(unheldFigures('It went from £412 to £448.', [NOTICE]), []);
});

Deno.test('a figure is the same however it is written', () => {
  const read = ['Lösöre\n1 000 000 kr\nÅrspremie\n2 148 kr', '{"fields":{"amount":{"amount":1500,"currency":"SEK"}}}'];
  assertEquals(unheldFigures('Premien är 2148 kr, självrisken 1\u00a0500 kr och lösöret 1,000,000 SEK.', read), []);
  assertEquals(unheldFigures('Det kostar 6.995,00 kr.', ['Totalt 6 995,00']), []);
});

Deno.test('numbers in columns beside each other each count alone', () => {
  assertEquals(unheldFigures('You used 350 kWh for £96.', ['120 350 96.40']), []);
});

Deno.test('a sum or a difference of what was read is held, and a sum of the figures the answer names', () => {
  const bills = ['Total due £96.40', 'Total due £127.34', 'Total due £80.00'];
  assertEquals(unheldFigures('You paid £223.74 for the two.', bills), []);
  assertEquals(unheldFigures('It rose by £35.40.', [NOTICE]), []);
  assertEquals(unheldFigures('£96.40, £127.34 and £80.00: £303.74 in all.', bills), []);
  assertEquals(unheldFigures('You paid £303.99 in all.', bills), ['£303.99']);
});

Deno.test('counts, days, times, years and where a link leads are not figures to look for', () => {
  assertEquals(unheldFigures('3 papers from 2027, at 14:30: [the policy](</archive/documents/2025/HOM 9981.pdf>), 12 pages.', ['nothing']), []);
});

Deno.test('of amounts alone, other numbers are left', () => {
  assertEquals(unheldFigures('It is 450 GB, and £250.', ['nothing'], { amountsOnly: true }), ['£250']);
});

/** What a listing says of a file with these amounts. */
const listed = (amounts: Record<string, number[]>): Map<string, string> =>
  new Map(
    Object.entries(amounts).map(([path, values]) => [
      path,
      JSON.stringify({ path, width: 595, documentDate: '2025-10-03', fields: Object.fromEntries(values.map((amount, i) => [`field${i}`, { amount, currency: 'GBP' }])) }),
    ]),
  );

Deno.test('the files an answer came from are those with the amounts it states, however they are written', () => {
  const bills = listed({ '/a': [96.4], '/b': [127.34], '/c': [80] });
  assertEquals(filesOfFigures('You paid **£223.74** in all: £127.34 in October and £96.40 in September.', bills), ['/a', '/b']);
  assertEquals(filesOfFigures('About £127.', bills), ['/b']);
  assertEquals(filesOfFigures('| October | 127,34 |', bills), ['/b']);
  assertEquals(filesOfFigures('Three bills came in 2025, 595 days ago.', bills), []);
});

Deno.test('a total without its parts names all the files, or the only two it is made of', () => {
  assertEquals(filesOfFigures('£223.74 in all.', listed({ '/a': [96.4], '/b': [127.34] })), ['/a', '/b']);
  assertEquals(filesOfFigures('£303.74 in all.', listed({ '/a': [96.4], '/b': [127.34], '/c': [80] })), ['/a', '/b', '/c']);
  assertEquals(filesOfFigures('It rose by £30.94.', listed({ '/a': [96.4], '/b': [127.34], '/c': [80] })), ['/a', '/b']);
  assertEquals(filesOfFigures('£30 in all.', listed({ '/a': [10], '/b': [20], '/c': [12], '/d': [18] })), []);
});

Deno.test('an amount more files have than the answer states names none of them', () => {
  const rent = listed({ '/jan': [900], '/feb': [900], '/deposit': [1500] });
  assertEquals(filesOfFigures('The rent is £900 a month.', rent), []);
  assertEquals(filesOfFigures('January £900, February £900.', rent), ['/jan', '/feb']);
  assertEquals(filesOfFigures('£3300 in all.', rent), ['/jan', '/feb', '/deposit']);
});

/** What a listing says of a file with these days. */
const dated = (files: Record<string, { documentDate: string; expires?: string }>): Map<string, string> =>
  new Map(
    Object.entries(files).map(([path, { documentDate, ...fields }]) => [path, JSON.stringify({ path, documentDate, addedAt: '2026-12-23T11:01:29.379Z', fields })]),
  );

Deno.test('the files an answer came from are those with the dates it gives, as its language writes them', () => {
  const papers = dated({
    '/policy': { documentDate: '2025-10-20', expires: '2026-10-31' },
    '/warranty': { documentDate: '2024-11-23', expires: '2026-11-22' },
    '/bill': { documentDate: '2025-10-03' },
  });
  assertEquals(filesOfFigures('The policy expires on **31 October 2026**.', papers), ['/policy']);
  assertEquals(filesOfFigures('Between 3 October and 31 December 2026 two run out.', papers), []);
  assertEquals(filesOfFigures('Garantin går ut den 22 november.', papers), ['/warranty']);
  assertEquals(filesOfFigures('| Warranty | 2026-11-22 |\n| Policy | 2026-10-31 |', papers), ['/policy', '/warranty']);
  assertEquals(filesOfFigures('It expires on 31 October 2027, and was added on 23 December 2026.', papers), []);
});

Deno.test('a date more files have than the answer gives names none of them', () => {
  const papers = dated({ '/a': { documentDate: '2025-10-20' }, '/b': { documentDate: '2025-10-20' }, '/c': { documentDate: '2024-10-20' } });
  assertEquals(filesOfFigures('It came on 20 October 2025.', papers), []);
  assertEquals(filesOfFigures('It came on 20 October.', papers), []);
  assertEquals(filesOfFigures('The letter is from 20 October 2025, the bill from 2025-10-20.', papers), ['/a', '/b']);
});

Deno.test('a date in digits with points between is no amount', () => {
  assertEquals(unheldFigures('Die Police endet am 31.10.2026.', [NOTICE]), []);
});
