import { agentConfig } from "./eslint/agents.mjs";

export default [
  // Flat config doesn't read .gitignore. dist/ and public/js are committed build output.
  { ignores: ["dist/**", "coverage/**", "output/**", "public/**", "node_modules/**", "eslint/agents.mjs"] },
  // Shared agent rules, vendored from skillet. Regenerate eslint/agents.mjs with
  // skillet's `sync:agent-lint`; never edit it by hand.
  ...agentConfig({ tsconfigRootDir: import.meta.dirname }),
  {
    // These `@ts-expect-error` lines are type tests: they assert that convert()'s public
    // types reject invalid routes and options. `@ts-ignore` and `@ts-nocheck` stay banned.
    name: "keystroke/type-tests",
    files: ["tests/convert.test.ts"],
    rules: {
      "@typescript-eslint/ban-ts-comment": [
        "error",
        { "ts-expect-error": "allow-with-description", "ts-ignore": true, "ts-nocheck": true },
      ],
    },
  },
  {
    // Legacy ratchet: files that already broke these rules when the agent config landed.
    // Files may only be removed from this list, never added. New files are always checked.
    name: "keystroke/legacy/no-prototype-lookup",
    files: ["src/convert/toLatex.ts", "src/html/Lexer.ts", "tests/playground.ts"],
    rules: { "agents/no-prototype-lookup": "off" },
  },
];
