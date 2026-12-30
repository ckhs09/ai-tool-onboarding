const path = require('node:path');
const { loadSiteConfig } = require('../packages/core/src');

const root = path.resolve(__dirname, '..');
const config = loadSiteConfig(root);
console.log(`Valid site config: ${config.source}`);
console.log(`Provider: ${config.provider.type} @ ${config.provider.baseUrl}`);
