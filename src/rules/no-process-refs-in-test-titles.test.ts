import { testTitleCallForms, testTitleFunctions } from "../shared/test-title-calls.ts";
import { RuleTester } from "../testing/rule-tester.ts";

import { noProcessRefsInTestTitlesRule } from "./no-process-refs-in-test-titles.ts";

import type { TestTitleCallForm } from "../shared/test-title-calls.ts";

const tester = new RuleTester({ languageOptions: { parserOptions: { lang: "ts" } } });

/** One expected diagnostic for the process reference `ref`. */
function processRef(ref: string) {
  return { messageId: "processRef", data: { ref } };
}

const lead =
  'import { describe, it, test } from "bun:test";\nconst c = true;\nconst rows = [[1]];\n';

const k6Lead =
  'import { check, group } from "k6";\nconst r = 1;\nconst label = "status is 200";\nconst role = "ADMIN";\n';

/** A call of `fn` in `form` with the title source `title`; a curried form takes `rows` for `.each`, else `c`. */
function titleCall(form: TestTitleCallForm, fn: string, title: string): string {
  if (form.modifier === null) return `${fn}(${title}, () => {});`;

  if (!form.curried) return `${fn}.${form.modifier}(${title}, () => {});`;

  return `${fn}.${form.modifier}(${form.modifier === "each" ? "rows" : "c"})(${title}, () => {});`;
}

function formName(form: TestTitleCallForm, fn: string): string {
  if (form.modifier === null) return fn;

  return form.curried ? `${fn}.${form.modifier}(…)(…)` : `${fn}.${form.modifier}`;
}

/** The option a consumer sets for its own spec, decision and acceptance IDs: `S10`, `D17`, `A14`. */
const withLetterIds = [{ extraPatterns: [String.raw`\b[SDA]\d+\b`] }];

const everyForm = testTitleFunctions.flatMap((fn) =>
  testTitleCallForms.map((form) => ({ fn, form })),
);

/** Names that look like IDs but are not (the comment rule's negatives): they pass in a title. */
const negatives = [
  "D1",
  "R2",
  "S3",
  "KV",
  "S3776",
  "TS7",
  "ES2022",
  "UTF-8",
  "SHA-256",
  "RFC 7231",
  "P99",
  "V8",
  "k6",
  "curl's HTTP 000",
  "a phase-locked loop",
  "the wave-form view",
  "a slice-of-3 batch",
  "a multiphase-3-step job",
];

tester.run("anti-slop/no-process-refs-in-test-titles", noProcessRefsInTestTitlesRule, {
  valid: [
    ...everyForm.map(({ fn, form }) => ({
      name: `a clean title passes in ${formName(form, fn)}`,
      code: `${lead}${titleCall(form, fn, '"returns 404 for a missing project"')}`,
    })),
    ...negatives.map((text) => ({
      name: `${text} in a title passes`,
      code: `${lead}it("reads ${text} before the write", () => {});`,
    })),
    {
      name: "a clean k6 group name passes",
      code: `${k6Lead}group("GET /v1/teams - 200", () => {});`,
    },
    {
      name: "a clean k6 check name passes",
      code: `${k6Lead}check(r, { "status is 200": () => true });`,
    },
    {
      name: "a group from another module passes",
      code: 'import { group } from "./lib.ts";\ngroup("rev-2 setup", () => {});',
    },
    {
      name: "a check from another module passes",
      code: 'import { check } from "./lib.ts";\ncheck(1, { "rev-2 holds": () => true });',
    },
    {
      name: "the checked value is not a check name",
      code: `${k6Lead}check("rev-2", { "status is 200": () => true });`,
    },
    {
      name: "a computed check key from a variable is not read",
      code: `${k6Lead}check(r, { [label]: () => true });`,
    },
    {
      name: "an ID in a check key's template substitution is not name text",
      code: `${k6Lead}check(r, { [\`as \${"rev-8"}: 200\`]: () => true });`,
    },
    {
      name: "a check whose names come from a variable passes",
      code: `${k6Lead}const sets = {};\ncheck(r, sets);`,
    },
    {
      name: "a spread in the check names is not read",
      code: `${k6Lead}const sets = {};\ncheck(r, { ...sets });`,
    },
    { name: "a call of an unrelated function passes", code: `${lead}foo("rev-2");` },
    { name: "RegExp.prototype.test passes", code: `${lead}/x/.test("rev-2");` },
    {
      name: "describe from another module passes",
      code: 'import { describe } from "other-module";\ndescribe("rev-2", () => {});',
    },
    {
      name: "a test from a helper module passes without the option",
      code: 'import { test } from "./helpers";\ntest("@rev-8 dark mode", async () => {});',
    },
    {
      name: "a test from a module outside the option passes",
      code: 'import { test } from "./other";\ntest("@rev-8 dark mode", async () => {});',
      options: [{ testModules: ["./helpers"] }],
    },
    {
      name: "describe on a local test passes",
      code: 'const test = { describe(name: string) {} };\ntest.describe("rev-2");',
    },
    {
      name: "a clean Playwright describe title passes",
      code: 'import { test } from "@playwright/test";\ntest.describe("members page", () => {});',
    },
    {
      name: "a Playwright fixme condition is not a title",
      code: 'import { test } from "@playwright/test";\ntest.fixme(true, "rev-2 is flaky");',
    },
    {
      name: "a clean Playwright fixme title passes",
      code: 'import { test } from "@playwright/test";\ntest.fixme("members page", async () => {});',
    },
    {
      name: "a Playwright fail condition is not a title",
      code: 'import { test } from "@playwright/test";\ntest.fail(true, "rev-2 is broken");',
    },
    {
      name: "fail on a test from another module passes",
      code: 'import { test } from "other-module";\ntest.fail("rev-2 holds", async () => {});\ntest.fail.only("rev-2 holds", async () => {});',
    },
    {
      name: "fixme on a test from another module passes",
      code: 'import { test } from "other-module";\ntest.fixme("rev-2 holds", async () => {});\ntest.describe.serial("rev-2 suite", () => {});',
    },
    {
      name: "a local function named test passes, even next to a bun:test import",
      code: 'import { it } from "bun:test";\nfunction test(name: string, fn: () => void) {}\ntest("rev-2", () => {});',
    },
    {
      name: "an ID in a template substitution is not title text",
      code: `${lead}it(\`runs \${"rev-8"} once\`, () => {});`,
    },
    {
      name: "an ID in the second argument is not title text",
      code: `${lead}it("runs once", () => "rev-8");`,
    },
    {
      name: "a consumer ID passes without extraPatterns",
      code: `${lead}it("keeps S10 and D17 apart", () => {});`,
    },
    {
      name: "extraPatterns match case-sensitively",
      code: `${lead}it("reads the s10 note", () => {});`,
      options: withLetterIds,
    },
    {
      name: "extraPatterns read titles only",
      code: `${lead}const label = "S10";\nit("runs once", () => label);`,
      options: withLetterIds,
    },
    ...everyForm
      .filter(({ form }) => form.curried)
      .map(({ fn, form }) => ({
        name: `the first call's argument is not the title in ${formName(form, fn)}`,
        code: `${lead}${fn}.${form.modifier}(${form.modifier === "each" ? '["rev-1"]' : '"rev-1"'})("returns 404 for a missing project", () => {});`,
      })),
  ],
  invalid: [
    ...everyForm.map(({ fn, form }) => ({
      name: `an ID in the title is reported in ${formName(form, fn)}`,
      code: `${lead}${titleCall(form, fn, '"rev-6 step 3"')}`,
      errors: [processRef("rev-6")],
    })),
    {
      name: "a template text part is read",
      code: `${lead}it(\`retries \${3} times per rev-8\`, () => {});`,
      errors: [processRef("rev-8")],
    },
    {
      name: "test.each(rows) curried",
      code: `${lead}test.each(rows)("phase 8 row", () => {});`,
      errors: [processRef("phase 8")],
    },
    {
      name: "it.skipIf(c) curried",
      code: `${lead}it.skipIf(c)("rev-6 holds", () => {});`,
      errors: [processRef("rev-6")],
    },
    {
      name: "describe.skip",
      code: `${lead}describe.skip("rev-8 suite", () => {});`,
      errors: [processRef("rev-8")],
    },
    {
      name: "an aliased import is resolved",
      code: 'import { test as t } from "bun:test";\nt("rev-1 holds", () => {});',
      errors: [processRef("rev-1")],
    },
    {
      name: "a k6 group name is read",
      code: `${k6Lead}group("rev-2 setup", () => {});`,
      errors: [processRef("rev-2")],
    },
    {
      name: "a k6 group name in a multi-line call is read",
      code: `${k6Lead}group(\n  "GET /v1/audit-logs - one row per deletion (rev-16)",\n  () => {},\n);`,
      errors: [processRef("rev-16")],
    },
    {
      name: "a k6 group template name is read",
      code: `${k6Lead}group(\`GET /v1/members/me [\${role}] - 200 (rev-6)\`, () => {});`,
      errors: [processRef("rev-6")],
    },
    {
      name: "a k6 check string key is read",
      code: `${k6Lead}check(r, { "denial is the rev-8 envelope": () => true });`,
      errors: [processRef("rev-8")],
    },
    {
      name: "a k6 check identifier key is read",
      code: `${k6Lead}check(r, { D4: () => true });`,
      options: withLetterIds,
      errors: [processRef("D4")],
    },
    {
      name: "a k6 check template-literal key is read",
      code: `${k6Lead}check(r, { [\`create as \${role}: id is not hex (rev-9)\`]: () => true });`,
      errors: [processRef("rev-9")],
    },
    {
      name: "a k6 check key in a multi-line call is read",
      code: `${k6Lead}check(\n  r,\n  {\n    "status is 200": () => true,\n    "row is in the org view [rev-16]": () => true,\n  },\n);`,
      errors: [processRef("rev-16")],
    },
    {
      name: "an aliased k6 import is resolved",
      code: 'import { check as verify, group as g } from "k6";\ng("rev-12 cancel", () => {});\nverify(1, { "rev-12 ok": () => true });',
      errors: [processRef("rev-12"), processRef("rev-12")],
    },
    {
      name: "a hyphen-form pin marker is reported whole",
      code: `${lead}it("keeps [PIN phase-4-initiate-race]", () => {});`,
      errors: [processRef("phase-4-initiate-race")],
    },
    {
      name: "a hyphen-form fix marker is reported whole",
      code: `${lead}it("FIXED phase-3-team-ids holds", () => {});`,
      errors: [processRef("phase-3-team-ids")],
    },
    {
      name: "an upper-case hyphen-form phase id is reported once",
      code: `${lead}it("follows PHASE-3-SPEC.md", () => {});`,
      errors: [processRef("PHASE-3-SPEC")],
    },
    {
      name: "a hyphen-form phase number with no slug is reported",
      code: `${lead}it("the frozen Phase-0 baseline holds", () => {});`,
      errors: [processRef("Phase-0")],
    },
    {
      name: "a hyphen-form phase id in a k6 check name is reported",
      code: `${k6Lead}check(r, { "one 201 + one 409 [phase-4-initiate-race]": () => true });`,
      errors: [processRef("phase-4-initiate-race")],
    },
    {
      name: "changelog wording in a title is reported",
      code: `${lead}it("no longer uses the cache", () => {});`,
      errors: [processRef("no longer uses")],
    },
    {
      name: "a vitest describe title is reported",
      code: 'import { describe } from "vitest";\ndescribe("rev-2", () => {});',
      errors: [processRef("rev-2")],
    },
    {
      name: "a vitest it title is reported",
      code: 'import { it } from "vitest";\nit.skip("rev-8 holds", () => {});',
      errors: [processRef("rev-8")],
    },
    {
      name: "a Playwright test title is reported",
      code: 'import { test } from "@playwright/test";\ntest("rev-1 holds", async () => {});',
      errors: [processRef("rev-1")],
    },
    {
      name: "a Playwright test.describe title is reported",
      code: 'import { test } from "@playwright/test";\ntest.describe("rev-8 suite", () => {});',
      errors: [processRef("rev-8")],
    },
    {
      name: "a Playwright test.describe modifier title is reported",
      code: 'import { test } from "@playwright/test";\ntest.describe.skip("phase 8 suite", () => {});',
      errors: [processRef("phase 8")],
    },
    {
      name: "a Playwright test.fixme title is reported",
      code: 'import { test } from "@playwright/test";\ntest.fixme("rev-2 holds", async () => {});',
      errors: [processRef("rev-2")],
    },
    {
      name: "a Playwright test.describe.fixme title is reported",
      code: 'import { test } from "@playwright/test";\ntest.describe.fixme("rev-2 suite", () => {});',
      errors: [processRef("rev-2")],
    },
    {
      name: "a Playwright test.describe.serial title is reported",
      code: 'import { test } from "@playwright/test";\ntest.describe.serial("rev-2 suite", () => {});',
      errors: [processRef("rev-2")],
    },
    {
      name: "a Playwright test.describe.parallel title is reported",
      code: 'import { test } from "@playwright/test";\ntest.describe.parallel("rev-8 suite", () => {});',
      errors: [processRef("rev-8")],
    },
    {
      name: "a fixme title on a test from a configured module is reported",
      code: 'import { test } from "./helpers";\ntest.fixme("@rev-8 dark mode", async () => {});',
      options: [{ testModules: ["./helpers"] }],
      errors: [processRef("rev-8")],
    },
    {
      name: "a Playwright test.fail title is reported",
      code: 'import { test } from "@playwright/test";\ntest.fail("rev-2 holds", async () => {});',
      errors: [processRef("rev-2")],
    },
    {
      name: "a Playwright test.fail.only title is reported",
      code: 'import { test } from "@playwright/test";\ntest.fail.only("rev-8 holds", async () => {});',
      errors: [processRef("rev-8")],
    },
    {
      name: "a Playwright test.describe.serial.only title is reported",
      code: 'import { test } from "@playwright/test";\ntest.describe.serial.only("rev-2 suite", () => {});',
      errors: [processRef("rev-2")],
    },
    {
      name: "a fail title on a test from a configured module is reported",
      code: 'import { test } from "./helpers";\ntest.fail("@rev-8 dark mode", async () => {});\ntest.fail.only("rev-2 holds", async () => {});',
      options: [{ testModules: ["./helpers"] }],
      errors: [processRef("rev-8"), processRef("rev-2")],
    },
    {
      name: "a Playwright tag is reported",
      code: 'import { test } from "@playwright/test";\ntest("dark mode @rev-8", async () => {});',
      errors: [processRef("rev-8")],
    },
    {
      name: "a tag on a test from a configured module is reported",
      code: 'import { test } from "./helpers";\ntest("@rev-8 dark mode", async () => {});',
      options: [{ testModules: ["./helpers", "./visual/helpers"] }],
      errors: [processRef("rev-8")],
    },
    {
      name: "a describe on a test from a configured module is reported",
      code: 'import { test as t } from "./visual/helpers";\nt.describe("rev-2 shell", () => {});',
      options: [{ testModules: ["./helpers", "./visual/helpers"] }],
      errors: [processRef("rev-2")],
    },
    {
      name: "k6 names and configured-module titles are both read in one file",
      code: 'import { group } from "k6";\nimport { test } from "./helpers";\ngroup("rev-6 members", () => {});\ntest("rev-2 holds", async () => {});',
      options: [{ testModules: ["./helpers"] }],
      errors: [processRef("rev-6"), processRef("rev-2")],
    },
    {
      name: "a computed modifier is read",
      code: `${lead}it["skip"]("rev-1 holds", () => {});`,
      errors: [processRef("rev-1")],
    },
    {
      name: "each extraPatterns match in a title is reported",
      code: `${lead}it("S10, D17 and A14 hold", () => {});`,
      options: withLetterIds,
      errors: [processRef("S10"), processRef("D17"), processRef("A14")],
    },
    {
      name: "extraPatterns and the default patterns report together, earliest first",
      code: `${lead}it("A14 holds after rev-2", () => {});`,
      options: withLetterIds,
      errors: [processRef("A14"), processRef("rev-2")],
    },
    {
      name: "extraPatterns and testModules apply together",
      code: 'import { test } from "./helpers";\ntest("S10 holds", async () => {});',
      options: [{ testModules: ["./helpers"], extraPatterns: [String.raw`\bS\d+\b`] }],
      errors: [processRef("S10")],
    },
  ],
});
