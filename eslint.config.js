// Règles du projet : le recommandé d'ESLint, appliqué au serveur (CommonJS, Node)
// et au frontend (scripts classiques chargés par les pages, sans modules ni build).
const js = require('@eslint/js');
const globals = require('globals');

module.exports = [
  { ignores: ['node_modules/**', 'public/js/qrcode.js', 'tools/**'] }, // qrcode.js : bibliothèque tierce ; tools/ : générateur de cours (dev uniquement)
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: { ecmaVersion: 2023, sourceType: 'commonjs', globals: globals.node },
    rules: {
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }],
      eqeqeq: ['error', 'smart']
    }
  },
  {
    // Frontend : les scripts se partagent des fonctions globales (client.js, sound.js...),
    // donc pas de no-undef ; les variables locales inutilisées restent signalées
    files: ['public/js/**/*.js'],
    languageOptions: { sourceType: 'script', globals: { ...globals.browser, io: 'readonly' } },
    rules: {
      'no-undef': 'off',
      'no-unused-vars': ['error', { vars: 'local', args: 'none', caughtErrors: 'none' }]
    }
  }
];
