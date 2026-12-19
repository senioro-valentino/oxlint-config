# Vendored no-comment-slop comment rules

Source: [eslint-plugin-no-comment-slop](https://github.com/jantimon/eslint-plugin-no-comment-slop) 0.6.0 from npm, `dist/index.js`.

Vendored here:

- `comments.ts`: the shared comment helpers (directive detection, `//` run grouping, line splitting, file-header and export association).
- `../../rules/max-comment-lines.ts`: `max-comment-lines`.
- `../../rules/no-banner-comment.ts`: `no-banner-comment`.
- `LICENSE`: the upstream MIT license, kept verbatim. Keep it with every copy.

The other upstream rules are not vendored.

## Local changes

`max-comment-lines` counts one budget per comment:

- A blank line never resets the count. Upstream split a JSDoc into sections at blank lines and tags, each with its own budget.
- A non-export JSDoc holds at most 5 non-blank lines (`jsdocMax`), of which at most 3 are prose (`jsdocProseMax`; `headerMax` for a file header). Only `@param`, `@returns`, `@throws`, `@template` and `@typeParam` sections may use the rest. A structural tag section ends at the next tag or blank line.
- A JSDoc that documents an export holds at most 10 non-blank lines (`exportMax`). The upstream options `jsdocSectionMax`, `exportDescriptionMax` and `exportTagMax` are gone.
- Code fences count. Only an `@example` section is exempt, as upstream: it ends at the next tag or at a blank line outside a fence, and a fence opened inside it stays exempt to its closing line.
- A directive comment inside a `//` run is left out of the count, and the rest of the run still counts. Upstream skipped the whole run.
- The rule reports each comment once.
- A `maxWidth` option (default 120) reports each comment line wider than the cap, measured over the whole physical line in code points with a tab as 4 columns. A line holding a URL (`<scheme>://`) and a line inside an `@example` section or a fenced block are exempt.

`no-banner-comment` also matches box-drawing characters (U+2500 to U+257F):

- A ruler is a run of one box-drawing character at the configured `minLength`.
- A heading starts with two or more of one box-drawing character, a space and a title, and may close with the same character. The fix keeps `// <title>`, as for ASCII titled banners.

Both rules use Oxlint's `createOnce` API and types. They drop upstream's ESLint and rslint shims and its docs URLs.

`comments.ts` and both rules were formatted once with oxfmt defaults, then the whitespace-only autofix of `require-readable-spacing` was applied. The logic is unchanged by that pass.

## Updating

Compare a newer upstream `dist/index.js` with this revision, port relevant fixes, keep the changes above, and update this record. Tests live in `../../rules/max-comment-lines.test.ts` and `../../rules/no-banner-comment.test.ts`.
