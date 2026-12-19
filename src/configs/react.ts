// The React layer: built-in plugins only, no JS plugin. List it after `base`; it relaxes one `base` rule for JSX.
import type { OxlintConfig } from "oxlint";

/** The built-in react and jsx-a11y plugins, 11 react rules and a JSX-friendly no-misused-promises. */
export const react: OxlintConfig = {
  plugins: ["react", "jsx-a11y"],
  rules: {
    "react/react-in-jsx-scope": "off",
    "typescript/no-misused-promises": [
      "error",
      {
        checksVoidReturn: {
          attributes: false,
          arguments: false,
          properties: false,
        },
      },
    ],
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["error", { allowConstantExport: true }],
    "react/jsx-no-target-blank": "error",
    "react/no-array-index-key": "error",
    "react/jsx-no-useless-fragment": "error",
    "react/no-danger": "error",
    "react/jsx-no-constructed-context-values": "error",
    "react/no-object-type-as-default-prop": "error",
    "react/button-has-type": "error",
    "react/no-unescaped-entities": "error",
  },
};
