#!/usr/bin/env node
// Lexical index only: never executes or rewrites the protected bundle.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
const root = new URL('../', import.meta.url);
const source = readFileSync(new URL('src/runtime/experienceCore.js', root), 'utf8');
const unique = values => [...new Set(values)].sort();
export function inventory() {
  const tokens = unique(source.match(/\bdata-[\w-]+/g) || []);
  return {
    note: 'Lexical index, not a list of required inputs. Excerpts include reads, writes and generated state.',
    sha256: createHash('sha256').update(source).digest('hex'),
    tokens: tokens.map(token => {
      const excerpts = [];
      let at = source.indexOf(token);
      while (at !== -1) {
        excerpts.push(source.slice(Math.max(0, at - 75), Math.min(source.length, at + token.length + 100)));
        at = source.indexOf(token, at + token.length);
      }
      return { token, excerpts: unique(excerpts) };
    }),
    // Includes helper-call selector literals, not just querySelector calls.
    domLiterals: unique([...source.matchAll(/([`"'])([^`"'\n]*?(?:\[data-|\.nav-|\.production|\.credits-|\.testimonial|\.scroll-to|\.trailer-|\.btn__)[^`"'\n]*?)\1/g)].map(m => m[2])),
    domMethodArguments: unique([...source.matchAll(/\.(?:querySelectorAll|querySelector|closest|matches|getAttribute|setAttribute|hasAttribute|removeAttribute)\(([`"'])(.*?)\1/g)].map(m => m[2])),
    datasetMembers: unique([...source.matchAll(/\.dataset\.([A-Za-z]+)/g)].map(m => m[1])),
    cssProperties: unique(source.match(/--[a-z][\w-]+/g) || []),
    galleryNumericMapping: Object.fromEntries([...source.matchAll(/"(data-disc-[\w-]+)":`([^`]+)`/g)].map(m => [m[1], m[2]])),
  };
}
export const inventoryPath = fileURLToPath(new URL('docs/runtime-contract-inventory.json', root));
if (process.argv.includes('--write')) {
  writeFileSync(inventoryPath, JSON.stringify(inventory(), null, 2) + '\n');
  console.log(`Wrote ${inventoryPath}`);
}
