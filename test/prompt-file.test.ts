/**
 * The commands prompt is a file an operator can edit: `mod setup` installs it into /etc, never over
 * an edited copy, and the per-request context goes after it so the text stays a stable prefix.
 */

import { assert, assertEquals } from '@std/assert';
import { createTestContext, type ShellClient, testCommands } from '@ein/testing';
import { languageOf } from '../lib/language.ts';
import { COMMANDS_PROMPT_PATH, commandsSystem, stampedMessage } from '../lib/prompt-native.ts';

const shipped = await Deno.readTextFile(new URL('../etc/assistant-prompt.md', import.meta.url));

Deno.test('the per-request context follows the prompt text, which is unchanged', () => {
  const system = commandsSystem(shipped, { user: { name: 'Anna Exempel', path: '/archive/people/Anna_Exempel' } });
  assert(system.startsWith(shipped.trim()), 'the file is a prefix of every system message');
  assert(system.slice(shipped.trim().length).includes('Anna_Exempel'), 'the user comes after it');
  // Nothing that changes per message is in it: the time travels with each user message.
  assertEquals(commandsSystem(shipped, { user: { name: 'Anna Exempel', path: '/archive/people/Anna_Exempel' } }), system);
  assert(!/\d{4}-\d{2}-\d{2}/.test(system.slice(shipped.trim().length)), 'no date in the system message');
});

Deno.test("the context names the system's language, English when none is set", () => {
  assert(commandsSystem(shipped, { language: 'sv' }).includes("The system's language is Swedish."));
  assert(commandsSystem(shipped, {}).includes("The system's language is English."));
});

Deno.test('a user message carries its own time and what the app showed', () => {
  const at = new Date(2026, 0, 6, 9, 5);
  assertEquals(stampedMessage('hej', at), '[Tue 2026-01-06 09:05] hej');
  assertEquals(stampedMessage('den här', at, { lightbox: '/archive/albums/A/files/x.jpg' }), '[Tue 2026-01-06 09:05 · open picture /archive/albums/A/files/x.jpg] den här');
});

Deno.test('the stamp says in words which screen is open, how it is set and its node; an address only for a nameless one', () => {
  const at = new Date(2026, 0, 6, 9, 5);
  assertEquals(stampedMessage('vad är det här?', at, { route: '/settings' }), '[Tue 2026-01-06 09:05 · on screen: web address /settings · reply in Swedish] vad är det här?');
  assertEquals(
    stampedMessage('vad är det här?', at, { route: '/settings?tab=modules', section: 'Settings', title: 'Settings', about: 'How this installation is configured' }),
    '[Tue 2026-01-06 09:05 · on screen: Settings, "How this installation is configured", ?tab=modules · reply in Swedish] vad är det här?',
  );
  assertEquals(
    stampedMessage('vem är det?', at, {
      route: '/people/Anna_Exempel?tab=family',
      section: 'People',
      title: 'Anna Exempel',
      node: '/archive/people/Anna_Exempel',
      lightbox: '/archive/albums/A/files/x.jpg',
    }),
    '[Tue 2026-01-06 09:05 · on screen: People › Anna Exempel, ?tab=family, about node /archive/people/Anna_Exempel · open picture /archive/albums/A/files/x.jpg · reply in Swedish] vem är det?',
  );
});

Deno.test('the language of a message is told by its small words, and not for a short, a mixed or another language', () => {
  for (
    const [message, language] of [
      ['What am I looking at?', 'English'],
      ['What cards can I put on a dashboard?', 'English'],
      ['Run a command to touch a file called test.txt', 'English'],
      ['Was machen wir am Montag?', undefined],
      ['When does our home insurance with Trygghem Försäkring renew?', 'English'],
      ['Show my 10 latest weights as a table', 'English'],
      ['När går hemförsäkringen ut?', undefined],
      ['Vad kostade cykeln vi köpte?', 'Swedish'],
      ['Visa bilder från 2019 på mig', 'Swedish'],
      ['Hvad har vi betalt for det?', undefined],
      ['Was ist das für ein Dokument, und wie alt?', undefined],
      ['ok', undefined],
      ['Anna Exempel', undefined],
    ] as const
  ) assertEquals(languageOf(message), language, message);
});

const testCtx = createTestContext({ modules: ['assistant'], boot: true });
let client: ShellClient;

Deno.test({
  name: 'mod setup installs the prompt and keeps an edited one',
  sanitizeResources: false,
  sanitizeOps: false,
}, async (t) => {
  await testCtx.setup();
  client = await testCtx.server.createShellClient();
  const cmd = testCommands(client);
  try {
    await t.step('the shipped text is in /etc', async () => {
      const installed = await client.exec(`cat ${COMMANDS_PROMPT_PATH}`);
      assertEquals(installed.success, true);
      assertEquals(`${installed.data}`.trim(), shipped.trim());
    });

    await t.step('setup again leaves an edit alone', async () => {
      await cmd.shouldSucceed(`echo 'Svara kort.' > ${COMMANDS_PROMPT_PATH}`);
      await cmd.shouldSucceed('mod setup assistant');
      const after = await client.exec(`cat ${COMMANDS_PROMPT_PATH}`);
      assertEquals(`${after.data}`.trim(), 'Svara kort.');
    });
  } finally {
    client.close();
    await testCtx.teardown();
  }
});
