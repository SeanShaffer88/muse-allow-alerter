import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === '--help') {
    console.log('Usage: node inspect.mjs — read the bundled userscript settings without launching a browser.');
    return;
  }
  if (args.length) throw new Error('Unknown argument. Use --help.');
  const source = await readFile(new URL('./muse-allow-alerter.user.js', import.meta.url), 'utf8');
  // Compile only for syntax validation; never run the userscript or create a browser context.
  new Script(source, { filename: 'muse-allow-alerter.user.js' });
  const header = source.match(/^\/\/ ==UserScript==\r?\n([\s\S]+?)^\/\/ ==\/UserScript==\s*$/m)?.[1];
  if (!header) throw new Error('Userscript metadata block is missing.');
  const metadata = {};
  for (const [, key, value] of header.matchAll(/^\/\/\s+@(name|version|match|run-at|grant)\s+([^\r\n]+)/gm)) {
    (metadata[key] ??= []).push(value.trim());
  }
  for (const key of ['name', 'version', 'match', 'run-at', 'grant']) {
    if (!metadata[key]?.length) throw new Error('Missing userscript metadata: ' + key);
  }
  const settings = {};
  for (const key of ['ENABLE_SOUND', 'PING_EVERY_MS', 'FLASH_TITLE', 'SHOW_BADGE', 'OUTLINE_BUTTON']) {
    const type = key === 'PING_EVERY_MS' ? '[1-9][0-9]*' : '(?:true|false)';
    const raw = source.match(new RegExp('^\\s*const ' + key + '\\s*=\\s*(' + type + ');', 'm'))?.[1];
    if (raw === undefined) throw new Error('Missing or unsupported setting: ' + key);
    settings[key] = JSON.parse(raw);
    if (key === 'PING_EVERY_MS' && !Number.isSafeInteger(settings[key])) {
      throw new Error('Ping interval is outside the supported integer range.');
    }
  }
  console.log(JSON.stringify({
    schemaVersion: 1,
    name: metadata.name[0], version: metadata.version[0], matches: metadata.match,
    runAt: metadata['run-at'][0], grants: metadata.grant, settings,
  }));
}
main().catch(error => {
  console.error('Could not inspect userscript: ' + error.message);
  process.exitCode = 1;
});
