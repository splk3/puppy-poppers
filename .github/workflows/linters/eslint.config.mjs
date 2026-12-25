import defaults from "/action/lib/.automation/eslint.config.mjs";

export default [
  ...defaults,
  {
    files: ["**/game.js"],
    rules: {
      "no-unused-vars": ["error", { args: "none" }],
    },
  },
];
