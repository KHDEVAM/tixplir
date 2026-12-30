#!/usr/bin/env node
import { cpSync, existsSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const [command, target] = process.argv.slice(2);
if (command !== 'new' || !target) {
  console.log('Usage: tixplir new <folder>');
  process.exit(command ? 1 : 0);
}
const here = fileURLToPath(new URL('..', import.meta.url)), to = resolve(target);
if (existsSync(to) && readdirSync(to).length) { console.error(`${to} is not empty.`); process.exit(1); }
cpSync(join(here, 'template'), to, { recursive: true });
renameSync(join(to, 'gitignore'), join(to, '.gitignore')); // npm never packs a .gitignore
writeFileSync(join(to, '.npmrc'), 'allow-remote=root\n'); // npm 12 blocks packages outside the registry; npm never packs an .npmrc
const { version } = JSON.parse(readFileSync(join(here, 'package.json'), 'utf8')), file = join(to, 'package.json');
const pkg = JSON.parse(readFileSync(file, 'utf8'));
pkg.name = basename(to).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'my-game';
pkg.dependencies.tixplir = `https://github.com/KHDEVAM/tixplir/releases/download/v${version}/tixplir-${version}.tgz`;
writeFileSync(file, `${JSON.stringify(pkg, null, 2)}\n`);
console.log(`Created ${to}\n\n  cd ${target}\n  npm install\n  npm run dev\n`);
