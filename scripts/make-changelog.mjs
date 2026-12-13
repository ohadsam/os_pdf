// web/changelog.json is the single source of "what's new" (in-app sheet, update box, release notes). This writes docs/CHANGELOG.md from it.
// `node scripts/make-changelog.mjs --check` fails when the committed file is stale (used by a unit test).
import { readFileSync, writeFileSync } from 'node:fs';
export function render(list) {
  return '# Changelog\n\nGenerated from `web/changelog.json` by `npm run changelog` - edit that file, not this one. Each version lists English then Hebrew lines.\n\n'
    + list.map((e) => `## ${e.v}\n\n_${e.date}_\n\n${e.en.map((l) => `- en: ${l}`).join('\n')}\n${e.he.map((l) => `- he: ${l}`).join('\n')}\n`).join('\n');
}
/** The section of one version, as the GitHub release notes. */
export function notesFor(list, v) { const e = list.find((x) => x.v === v); return e ? [...e.en.map((l) => `- en: ${l}`), ...e.he.map((l) => `- he: ${l}`)].join('\n') + '\n' : ''; }
if (import.meta.url === `file://${process.argv[1]}`) {
  const list = JSON.parse(readFileSync('web/changelog.json', 'utf8'));
  if (process.argv[2] === '--notes') process.stdout.write(notesFor(list, process.argv[3] || JSON.parse(readFileSync('web/version.json', 'utf8')).version));
  else if (process.argv[2] === '--check') { if (readFileSync('docs/CHANGELOG.md', 'utf8') !== render(list)) { console.error('docs/CHANGELOG.md is stale: run npm run changelog'); process.exit(1); } }
  else { writeFileSync('docs/CHANGELOG.md', render(list)); console.log('docs/CHANGELOG.md written'); }
}
