// Fails the build if the built page has an inline script the Content-Security-Policy would block
// (the site would then load without its styles). Run after `ng build`.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const root = process.argv[2] || 'dist/desporto24';
const pages = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (name.endsWith('.html')) pages.push(path);
  }
})(root);

let failed = false;
for (const page of pages) {
  const html = readFileSync(page, 'utf8');
  const csp = (html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/) || [])[1];
  if (!csp) continue;
  const scriptSrc = (csp.split(';').map(p => p.trim()).find(p => p.startsWith('script-src')) || '');
  for (const m of html.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/g)) {
    const attrs = m[1] || '';
    if (/\ssrc=/.test(attrs) || /type="application\/ld\+json"/.test(attrs)) continue;
    const hash = "'sha256-" + createHash('sha256').update(m[2], 'utf8').digest('base64') + "'";
    if (!scriptSrc.includes(hash)) {
      console.error(`CSP: inline script in ${page} is not allowed. Add ${hash} to script-src in src/index.html.`);
      failed = true;
    }
  }
  if (/\son[a-z]+="/i.test(html.replace(/<meta[^>]*>/g, ''))) {
    console.error(`CSP: inline event handler in ${page} would be blocked.`);
    failed = true;
  }
}
if (failed) process.exit(1);
console.log(`CSP check: ${pages.length} pages OK`);
