#!/usr/bin/env node
// scripts/sync-data.js
// Copies canonical data files to public/data/ for Angular runtime access.
'use strict';

const { readFileSync, mkdirSync, copyFileSync, existsSync, unlinkSync } = require('fs');
const { join } = require('path');

const ROOT = join(__dirname, '..');
// Questions and answer keys are served only by the authenticated API. Keep the
// canonical data/questions.json file for administrative catalog publishing.
const FILES = ['services.json', 'concepts.json', 'domains.json', 'catalog.json'];

mkdirSync(join(ROOT, 'public/data'), { recursive: true });
const retiredQuestionCopy = join(ROOT, 'public/data/questions.json');
if (existsSync(retiredQuestionCopy)) unlinkSync(retiredQuestionCopy);

console.log('\n── Sync Data ─────────────────────────────────────────────────');
for (const file of FILES) {
  const src = join(ROOT, 'data', file);
  const dest = join(ROOT, 'public/data', file);
  copyFileSync(src, dest);
  const size = readFileSync(dest, 'utf8').length;
  console.log(`  ✓ ${file} → public/data/${file} (${(size / 1024).toFixed(1)} KB)`);
}
console.log('  Done.\n');
