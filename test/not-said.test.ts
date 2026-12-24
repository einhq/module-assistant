import { assertEquals } from '@std/assert';
import { saysNotSaid } from '@assistant/not-said';

Deno.test('an answer that what was read does not say it is told, in English and Swedish', () => {
  for (
    const answer of [
      'The policy document does not explain why the premium went up.',
      "The notice doesn't specify an excess.",
      'The excess is not stated.',
      'Dokumentet innehåller inte någon förklaring till varför premien höjdes.',
      'Det framgår inte av brevet.',
    ]
  ) assertEquals(saysNotSaid(answer), true, answer);
});

Deno.test('an answer, and one that a thing is not there, are not', () => {
  for (
    const answer of [
      'The excess is £250.',
      'There are no pictures of Bo in the archive.',
      'Det finns inga bilder på Bo.',
      'Självrisken är 1 500 kr, och du behöver inte göra något.',
    ]
  ) assertEquals(saysNotSaid(answer), false, answer);
});
