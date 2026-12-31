const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const required = [
  'README.md',
  ...fs.readdirSync(path.join(root, 'docs')).filter((file) => file.endsWith('.md')).sort().map((file) => path.join('docs', file)),
];
const missing = required.filter((file) => !fs.existsSync(path.join(root, file)));
if (missing.length) {
  console.error(`Missing documentation: ${missing.join(', ')}`);
  process.exit(1);
}
console.log(`Documentation check passed (${required.length} files).`);

