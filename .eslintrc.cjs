/** Lint rules focused on the security invariants of the agent. */
module.exports = {
  root: true,
  env: { es2022: true, node: true, browser: true },
  parser: "@typescript-eslint/parser",
  parserOptions: { ecmaVersion: 2022, sourceType: "module", ecmaFeatures: { jsx: true } },
  plugins: ["@typescript-eslint"],
  extends: ["eslint:recommended", "plugin:@typescript-eslint/recommended"],
  ignorePatterns: [
    "node_modules",
    "dist",
    ".next",
    "contracts/out",
    "contracts/cache",
    "contracts/lib",
    "packages/database/generated",
    "*.d.ts",
  ],
  rules: {
    "no-undef": "off",
    "no-console": "off",
    "@typescript-eslint/no-explicit-any": "error",
    "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
    "@typescript-eslint/consistent-type-imports": "off",
    // The reasoning layer must never reach shell or dynamic evaluation.
    "no-eval": "error",
    "no-implied-eval": "error",
    "no-new-func": "error",
  },
};
