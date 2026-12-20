const javascript = require("@eslint/js");
const next = require("@next/eslint-plugin-next");
const typescript = require("@typescript-eslint/eslint-plugin");
const parser = require("@typescript-eslint/parser");
const hooks = require("eslint-plugin-react-hooks");

module.exports = [
  { ignores: [".next/**", "mobile/**", "android/**", "artifacts/**", "node_modules/**"] },
  {
    files: ["**/*.{js,jsx,ts,tsx}"],
    languageOptions: { parser, parserOptions: { ecmaFeatures: { jsx: true } } },
    plugins: { "@next/next": next, "@typescript-eslint": typescript, "react-hooks": hooks },
    rules: {
      ...javascript.configs.recommended.rules,
      ...typescript.configs.recommended.rules,
      ...next.configs["core-web-vitals"].rules,
      ...hooks.configs.recommended.rules,
      "no-undef": "off",
    },
  },
];
