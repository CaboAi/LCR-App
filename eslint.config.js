const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");
const { expo } = require("./app.json");

const compilerAdoptionRules = {
  "react-hooks/preserve-manual-memoization": "warn",
  "react-hooks/refs": "warn",
  "react-hooks/immutability": "warn",
  "react-hooks/set-state-in-effect": "warn",
};

module.exports = defineConfig([
  expoConfig,
  { ignores: ["dist/**", ".expo/**", "supabase/**"] },
  {
    // Compiler diagnostics remain visible during gradual adoption. Enabling
    // React Compiler restores Expo's strict preset automatically.
    rules: expo.experiments?.reactCompiler ? {} : compilerAdoptionRules,
  },
]);
