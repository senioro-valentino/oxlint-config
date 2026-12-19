import { RuleTester } from "../testing/rule-tester.ts";

import { requireSafetyCommentForTypeAssertionRule } from "./require-safety-comment-for-type-assertion.ts";

const tester = new RuleTester({ languageOptions: { parserOptions: { lang: "ts" } } });
const error = { messageId: "missingSafetyComment" };

tester.run(
  "anti-slop/require-safety-comment-for-type-assertion (custom markers)",
  requireSafetyCommentForTypeAssertionRule,
  {
    valid: [
      {
        code: "// INVARIANT: The caller parsed this input.\nconst value = input as User;",
        options: [{ markers: ["INVARIANT"] }],
      },
      {
        code: "// SAFETY: The caller parsed this input.\nconst value = input as User;",
        options: [{ markers: ["INVARIANT", "SAFETY"] }],
      },
      {
        code: "// SAFE+: The caller parsed this input.\nconst value = input as User;",
        options: [{ markers: ["SAFE+"] }],
      },
    ],
    invalid: [
      {
        code: "// SAFETY: This marker is not configured.\nconst value = input as User;",
        options: [{ markers: ["INVARIANT"] }],
        errors: [error],
      },
      {
        code: "// INVARIANT:   \nconst value = input as User;",
        options: [{ markers: ["INVARIANT"] }],
        errors: [error],
      },
    ],
  },
);

tester.run(
  "anti-slop/require-safety-comment-for-type-assertion",
  requireSafetyCommentForTypeAssertionRule,
  {
    valid: [
      "const values = [1, 2] as const;",
      "const value = <const>{ id: 'one' };",
      "// SAFETY: The parser established the UserId invariant.\nconst id = value as UserId;",
      "function parse(): UserId {\n// SAFETY: Validation above established the UserId invariant.\nreturn value as UserId;\n}",
      "const id = /* SAFETY: Validation established the UserId invariant. */ value as UserId;",
      "// SAFETY: The parser established the exported UserId invariant.\nexport const id = value as UserId;",
      "/* SAFETY:\n * The parser established the exported UserId invariant.\n */\nexport const id = value as UserId;",
    ],
    invalid: [
      { code: "const id = value as UserId;", errors: [error] },
      { code: "const id = <UserId>value;", errors: [error] },
      { code: "const id = value as UserId; // SAFETY: Too late.", errors: [error] },
      {
        code: "// This cast seems fine.\nconst id = value as UserId;",
        errors: [error],
      },
      { code: "// SAFETY:\nconst id = value as UserId;", errors: [error] },
      { code: "// SAFETY:   \nconst id = value as UserId;", errors: [error] },
      { code: "const id = /* SAFETY: */ value as UserId;", errors: [error] },
      { code: "export const id = value as UserId;", errors: [error] },
      {
        code: "// This is not a safety justification.\nexport const id = value as UserId;",
        errors: [error],
      },
    ],
  },
);

const boilerplate = { messageId: "boilerplateSafety" };
const namesNothing = { messageId: "safetyNamesNothing" };

tester.run(
  "anti-slop/require-safety-comment-for-type-assertion (SAFETY comment quality)",
  requireSafetyCommentForTypeAssertionRule,
  {
    valid: [
      // Names the cast's variable.
      "// SAFETY: row.kind was checked against VersionKind above\nconst version = row as VersionRow;",
      // Names only the asserted type.
      "// SAFETY: the parser checked every VersionRow field.\nconst version = input as VersionRow;",
      // A `//` line that directly continues the comment counts.
      "// SAFETY: the parser checked every field\n// of row before this point.\nconst version = row as VersionRow;",
      // A chained cast is one assertion: naming its target type covers the `as unknown` link too.
      "// SAFETY: the fake implements every D1Database member the worker calls.\nconst db = stub as unknown as D1Database;",
      // Nothing to name: no identifier and no named type.
      "// SAFETY: the empty seed only ever receives numbers.\nconst seed = [] as number[];",
      // The stock text appears, but not at the start.
      "// SAFETY: row is checked, so local checks establish the asserted contract before this cast.\nconst version = row as VersionRow;",
      // A chained cast is one assertion: naming only the inner value covers the outer link too.
      "// SAFETY: stub implements every member the worker calls.\nconst db = stub as unknown as D1Database;",
      // Of two marker comments, the nearest one is judged.
      "// SAFETY: validated earlier.\n// SAFETY: row is a VersionRow.\nconst version = row as VersionRow;",
      // Names an array member and a call argument of the asserted expression.
      "// SAFETY: pair holds two checked members.\nconst value = [left, pair] as Pair;",
      "// SAFETY: source was parsed above.\nconst value = read(source) as Row;",
      // A statement that owns no comment passes the search on to its parent.
      "// SAFETY: row was parsed above.\nif (row as Row) {}",
      // A custom marker passes the same quality checks.
      {
        code: "// INVARIANT: the caller parsed input into a User.\nconst value = input as User;",
        options: [{ markers: ["INVARIANT"] }],
      },
    ],
    invalid: [
      // The first stock string, then `x as Y`.
      {
        code: "// SAFETY: local checks establish the asserted contract before this cast.\nconst y = x as Y;",
        errors: [boilerplate],
      },
      // The second stock string, with the suffix the tree carries.
      {
        code: "// SAFETY: assertion documents a boundary the type checker cannot express; value is shaped by the surrounding fixture or contract.\nconst y = x as Y;",
        errors: [boilerplate],
      },
      // Case-insensitive and whitespace-normalised; a stock start fails even when the rest names the cast.
      {
        code: "// SAFETY:  Local checks   establish the ASSERTED contract before this cast: x is Y.\nconst y = x as Y;",
        errors: [boilerplate],
      },
      {
        code: "/* SAFETY:\n * assertion documents a boundary\n * the type checker cannot express.\n */\nconst y = x as Y;",
        errors: [boilerplate],
      },
      // Names nothing from the assertion.
      {
        code: "// SAFETY: validated earlier\nconst version = row as VersionRow;",
        errors: [namesNothing],
      },
      {
        code: "const version = /* SAFETY: validated earlier */ row as VersionRow;",
        errors: [namesNothing],
      },
      { code: "// SAFETY: validated earlier\nconst id = <UserId>value;", errors: [namesNothing] },
      // Whole words only, case-sensitive: `rows` and `versionrow` name neither `row` nor `VersionRow`.
      {
        code: "// SAFETY: all rows are a versionrow by now.\nconst version = row as VersionRow;",
        errors: [namesNothing],
      },
      // The declared variable is not part of the assertion.
      {
        code: "// SAFETY: version was validated earlier.\nconst version = row as VersionRow;",
        errors: [namesNothing],
      },
      // A blank line ends the comment: the second comment does not continue it.
      {
        code: "// SAFETY: validated earlier.\n\n// row is a VersionRow.\nconst version = row as VersionRow;",
        errors: [namesNothing],
      },
      // Unchanged: an assertion with no SAFETY comment keeps the existing message.
      { code: "const version = row as VersionRow;", errors: [error] },
      // The search stops at the nearest statement that owns comments.
      {
        code: "// SAFETY: row was parsed above.\nif (ready) {\n  use(row as Row);\n}",
        errors: [error],
      },
      // A stock string in the `<T>x` form.
      {
        code: "// SAFETY: local checks establish the asserted contract before this cast.\nconst y = <Y>x;",
        errors: [boilerplate],
      },
      // A chained cast is one assertion with the names of the whole chain, but each link reports.
      {
        code: "// SAFETY: validated earlier.\nconst db = stub as unknown as D1Database;",
        errors: [namesNothing, namesNothing],
      },
      {
        code: "// SAFETY: local checks establish the asserted contract before this cast.\nconst db = stub as unknown as D1Database;",
        errors: [boilerplate, boilerplate],
      },
      // A cast with nothing to name still fails on a stock string.
      {
        code: "// SAFETY: assertion documents a boundary the type checker cannot express.\nconst seed = [] as number[];",
        errors: [boilerplate],
      },
      // A `//` continuation line joins the stock-string check.
      {
        code: "// SAFETY: local checks establish the asserted\n// contract before this cast.\nconst version = row as VersionRow;",
        errors: [boilerplate],
      },
      // Only `//` lines continue a `//` comment: a following block comment does not.
      {
        code: "// SAFETY: validated earlier.\n/* row is a VersionRow. */\nconst version = row as VersionRow;",
        errors: [namesNothing],
      },
      // Case-sensitive: `Row` does not name `row`.
      {
        code: "// SAFETY: Row was validated earlier.\nconst version = row as VersionRow;",
        errors: [namesNothing],
      },
      // Of two marker comments, the nearest one is judged, even when the farther one names the cast.
      {
        code: "// SAFETY: row is a VersionRow.\n// SAFETY: validated earlier.\nconst version = row as VersionRow;",
        errors: [namesNothing],
      },
      // A custom marker gets both quality checks, and the messages name it.
      {
        code: "// INVARIANT: validated earlier.\nconst value = input as User;",
        options: [{ markers: ["INVARIANT"] }],
        errors: [{ messageId: "safetyNamesNothing", data: { marker: "INVARIANT" } }],
      },
      {
        code: "// INVARIANT: local checks establish the asserted contract before this cast.\nconst value = input as User;",
        options: [{ markers: ["INVARIANT"] }],
        errors: [{ messageId: "boilerplateSafety", data: { marker: "INVARIANT" } }],
      },
    ],
  },
);
