// The opt-in unicornJs layer: two eslint-plugin-unicorn rules that report more than oxlint's own versions of them. The
// consumer installs the plugin. It is no peer dependency: npm would then refuse to install this package beside an older
// version of the plugin, even in a project that does not use the layer. oxlint reserves the plugin name `unicorn`, so
// the layer calls it `unicorn-js`.
import type { OxlintConfig } from "oxlint";

import { testCaseFiles } from "./test-files.ts";

/** 2 eslint-plugin-unicorn rules; one is off in test cases. */
export const unicornJs: OxlintConfig = {
  jsPlugins: [{ name: "unicorn-js", specifier: "eslint-plugin-unicorn" }],
  rules: {
    "unicorn-js/prefer-includes": "error",
    "unicorn-js/prefer-string-raw": "error",
  },
  overrides: [
    {
      files: [...testCaseFiles],
      rules: { "unicorn-js/prefer-string-raw": "off" },
    },
  ],
};
