import { eslintCompatPlugin } from "@oxlint/plugins";

import { maxCommentLinesRule } from "./rules/max-comment-lines.ts";
import { noArrayFilterMapRule } from "./rules/no-array-filter-map.ts";
import { noBannerCommentRule } from "./rules/no-banner-comment.ts";
import { noCatchAndDefaultRule } from "./rules/no-catch-and-default.ts";
import { noReduceAccumulatorCopyRule } from "./rules/no-reduce-accumulator-copy.ts";
import { noChainedTypeAssertionsRule } from "./rules/no-chained-type-assertions.ts";
import { noConditionalEmptyObjectSpreadRule } from "./rules/no-conditional-empty-object-spread.ts";
import { noErrorMessageStringifyRule } from "./rules/no-error-message-stringify.ts";
import { noFocusedTestsRule } from "./rules/no-focused-tests.ts";
import { noLogAndRethrowRule } from "./rules/no-log-and-rethrow.ts";
import { noKnownValueWideningRule } from "./rules/no-known-value-widening.ts";
import { noModuleMockingRule } from "./rules/no-module-mocking.ts";
import { noMultiParameterCallbackReferenceRule } from "./rules/no-multi-parameter-callback-reference.ts";
import { noObjectParametersRule } from "./rules/no-object-parameters.ts";
import { noProcessRefsInCommentsRule } from "./rules/no-process-refs-in-comments.ts";
import { noProcessRefsInTestTitlesRule } from "./rules/no-process-refs-in-test-titles.ts";
import { noRedundantOptionalUndefinedRule } from "./rules/no-redundant-optional-undefined.ts";
import { noReflectApplyRule } from "./rules/no-reflect-apply.ts";
import { noReflectGetRule } from "./rules/no-reflect-get.ts";
import { noRuntimeTypeofRule } from "./rules/no-runtime-typeof.ts";
import { noShapeInSymbolNamesRule } from "./rules/no-shape-in-symbol-names.ts";
import { noUncheckedJsonRule } from "./rules/no-unchecked-json.ts";
import { noUnknownParametersRule } from "./rules/no-unknown-parameters.ts";
import { noUnknownReturnsRule } from "./rules/no-unknown-returns.ts";
import { noUnknownTypeAliasesRule } from "./rules/no-unknown-type-aliases.ts";
import { noUnsafeDictionaryTypeRule } from "./rules/no-unsafe-dictionary-type.ts";
import { noWidenThenAssertRule } from "./rules/no-widen-then-assert.ts";
import { requireDisableReasonRule } from "./rules/require-disable-reason.ts";
import { requireReadableSpacingRule } from "./rules/require-readable-spacing.ts";
import { requireSafetyCommentForTypeAssertionRule } from "./rules/require-safety-comment-for-type-assertion.ts";
import { requireSpecificAssertionRule } from "./rules/require-specific-assertion.ts";
import { requireSpyRestoreRule } from "./rules/require-spy-restore.ts";
import { requireTypedMockRule } from "./rules/require-typed-mock.ts";
import { requireZodNamespaceImportRule } from "./rules/require-zod-namespace-import.ts";

/** Generic Oxlint rules that reject low-evidence and low-signal implementation patterns. */
const antiSlopPlugin = eslintCompatPlugin({
  meta: { name: "anti-slop" },
  rules: {
    "max-comment-lines": maxCommentLinesRule,
    "no-array-filter-map": noArrayFilterMapRule,
    "no-banner-comment": noBannerCommentRule,
    "no-catch-and-default": noCatchAndDefaultRule,
    "no-reduce-accumulator-copy": noReduceAccumulatorCopyRule,
    "no-chained-type-assertions": noChainedTypeAssertionsRule,
    "no-conditional-empty-object-spread": noConditionalEmptyObjectSpreadRule,
    "no-error-message-stringify": noErrorMessageStringifyRule,
    "no-focused-tests": noFocusedTestsRule,
    "no-known-value-widening": noKnownValueWideningRule,
    "no-log-and-rethrow": noLogAndRethrowRule,
    "no-module-mocking": noModuleMockingRule,
    "no-multi-parameter-callback-reference": noMultiParameterCallbackReferenceRule,
    "no-object-parameters": noObjectParametersRule,
    "no-process-refs-in-comments": noProcessRefsInCommentsRule,
    "no-process-refs-in-test-titles": noProcessRefsInTestTitlesRule,
    "no-redundant-optional-undefined": noRedundantOptionalUndefinedRule,
    "no-reflect-apply": noReflectApplyRule,
    "no-reflect-get": noReflectGetRule,
    "no-runtime-typeof": noRuntimeTypeofRule,
    "no-shape-in-symbol-names": noShapeInSymbolNamesRule,
    "no-unsafe-dictionary-type": noUnsafeDictionaryTypeRule,
    "no-unchecked-json": noUncheckedJsonRule,
    "no-unknown-parameters": noUnknownParametersRule,
    "no-unknown-returns": noUnknownReturnsRule,
    "no-unknown-type-aliases": noUnknownTypeAliasesRule,
    "no-widen-then-assert": noWidenThenAssertRule,
    "require-disable-reason": requireDisableReasonRule,
    "require-readable-spacing": requireReadableSpacingRule,
    "require-safety-comment-for-type-assertion": requireSafetyCommentForTypeAssertionRule,
    "require-specific-assertion": requireSpecificAssertionRule,
    "require-spy-restore": requireSpyRestoreRule,
    "require-typed-mock": requireTypedMockRule,
    "require-zod-namespace-import": requireZodNamespaceImportRule,
  },
});

export default antiSlopPlugin;
