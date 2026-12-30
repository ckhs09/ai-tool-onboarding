const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const required = [
  'README.md',
  'docs/00-project-charter.md',
  'docs/01-product-requirements.md',
  'docs/02-user-flow.md',
  'docs/03-mvp-scope.md',
  'docs/04-architecture.md',
  'docs/05-technical-design.md',
  'docs/06-new-api-integration.md',
  'docs/07-ccswitch-integration.md',
  'docs/08-installer-and-downloads.md',
  'docs/09-security.md',
  'docs/10-testing.md',
  'docs/11-development-plan.md',
  'docs/13-technical-validation.md',
  'docs/14-windows-smoke-test.md',
  'docs/15-ci.md',
];
const missing = required.filter((file) => !fs.existsSync(path.join(root, file)));
if (missing.length) {
  console.error(`Missing documentation: ${missing.join(', ')}`);
  process.exit(1);
}
console.log(`Documentation check passed (${required.length} files).`);

