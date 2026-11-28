import js from "@eslint/js";
import tseslint from "typescript-eslint";

/** Shared flat config for TypeScript packages and Node services. */
export default tseslint.config(
  { ignores: ["dist/**", "coverage/**", "**/*.d.ts"] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    rules: {
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
      // NestJS modules are decorated classes with no members.
      "@typescript-eslint/no-extraneous-class": ["error", { allowWithDecorator: true }],
      "no-restricted-syntax": [
        "error",
        {
          selector: "CallExpression[callee.name='parseFloat']",
          message: "Money is bigint base units: use parseUsdc from @payday/sdk.",
        },
      ],
    },
  },
);
