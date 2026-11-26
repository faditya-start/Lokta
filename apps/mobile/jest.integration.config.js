// Integration tests talk to the local Supabase stack from plain Node, so they use the
// node preset instead of the React Native one (which installs native-only globals).
const base = require('./package.json').jest;

module.exports = {
  preset: 'jest-expo/node',
  transformIgnorePatterns: base.transformIgnorePatterns,
  testMatch: ['**/__tests__/**/*.integration.test.ts'],
};
