// oxlint's RuleTester, with each rule and case registered as a Vitest `describe` and `it`.
import { RuleTester } from "oxlint/plugins-dev";
import { describe, it } from "vitest";

RuleTester.describe = describe;

RuleTester.it = it;

RuleTester.itOnly = it.only;

export { RuleTester } from "oxlint/plugins-dev";
