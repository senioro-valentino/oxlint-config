// The fallback for when oxlint's alpha JS plugin API breaks: the same root config with every JS plugin part removed,
// so built-in and type-aware rules keep running and no package JS is loaded.
import type { DummyRuleMap, ExternalPluginEntry, OxlintConfig, OxlintOverride } from "oxlint";

/** Package-name prefixes oxlint strips when it names a bare string plugin entry. */
const pluginPrefixes = ["eslint-plugin", "oxlint-plugin"];

/** An entry written as `{ name, specifier }` rather than as a bare string. */
function isNamedEntry(entry: ExternalPluginEntry): entry is Exclude<ExternalPluginEntry, string> {
  return Object(entry) === entry;
}

/**
 * The rule prefix oxlint derives from a bare string entry's package name: `eslint-plugin-x` is `x`,
 * `@s/eslint-plugin-x` is `@s/x` and `@s/eslint-plugin` is `@s`; the same for `oxlint-plugin`.
 */
function derivedName(specifier: string): string {
  const segments = specifier.split("/");
  const scope = specifier.startsWith("@") ? segments[0] : undefined;
  const bare = (scope === undefined ? segments[0] : segments[1]) ?? "";

  const prefix = pluginPrefixes.find(
    (candidate) => bare === candidate || bare.startsWith(`${candidate}-`),
  );

  if (prefix === undefined) return scope === undefined ? bare : `${scope}/${bare}`;

  const rest = bare.slice(prefix.length + 1);

  if (scope === undefined) return rest;

  return rest === "" ? scope : `${scope}/${rest}`;
}

function entryName(entry: ExternalPluginEntry): string {
  return isNamedEntry(entry) ? entry.name : derivedName(entry);
}

/** The names of every JS plugin entry in a config: at its root, in its overrides and in what it extends. */
function pluginNames(config: OxlintConfig): string[] {
  const parts = [config, ...(config.overrides ?? [])];

  return [
    ...parts.flatMap((part) => (part.jsPlugins ?? []).map(entryName)),
    ...(config.extends ?? []).flatMap(pluginNames),
  ];
}

function keptRules(rules: DummyRuleMap, names: ReadonlySet<string>): DummyRuleMap {
  const prefixes = [...names].map((name) => `${name}/`);

  return Object.fromEntries(
    Object.entries(rules).filter(([id]) => !prefixes.some((prefix) => id.startsWith(prefix))),
  );
}

function strippedOverride(override: OxlintOverride, names: ReadonlySet<string>): OxlintOverride {
  const { jsPlugins: _jsPlugins, ...kept } = override;

  if (kept.rules !== undefined) kept.rules = keptRules(kept.rules, names);

  return kept;
}

function strippedConfig(config: OxlintConfig, names: ReadonlySet<string>): OxlintConfig {
  const { jsPlugins: _jsPlugins, ...kept } = config;

  if (kept.rules !== undefined) kept.rules = keptRules(kept.rules, names);

  if (kept.overrides !== undefined)
    kept.overrides = kept.overrides.map((part) => strippedOverride(part, names));

  if (kept.extends !== undefined)
    kept.extends = kept.extends.map((part) => strippedConfig(part, names));

  return kept;
}

/**
 * A copy of a root config with every JS plugin part removed: each `jsPlugins` entry and each rule under a removed
 * plugin's name, at the root, in overrides and in extended configs at any depth. Root unused-directive reports go
 * off, so disable comments for the removed rules do not fail the run. The argument is not changed.
 */
export function withoutJsPlugins(config: OxlintConfig): OxlintConfig {
  const copy = structuredClone(config);
  const stripped = strippedConfig(copy, new Set(pluginNames(copy)));

  return { ...stripped, options: { ...stripped.options, reportUnusedDisableDirectives: "off" } };
}
