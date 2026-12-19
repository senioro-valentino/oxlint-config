// The jest-bun jsPlugin: eslint-plugin-jest's rules, set up for tests that import from "bun:test".
// eslint-plugin-jest reads test functions only from the module named in `settings.jest.globalPackage`, and oxlint does
// not carry `settings` through `extends`. Each rule here gets a context whose `settings` name "bun:test", so the base
// config can turn the rules on without a `settings` copy in every workspace config.
import jest from "eslint-plugin-jest";

type JestRule = (typeof jest.rules)[string];

type JestRuleContext = Parameters<JestRule["create"]>[0];

const bunTestSettings = { jest: { globalPackage: "bun:test" } };

/** True when `key` names a property `context` has, on itself or on its prototype chain. */
function isContextKey(
  context: JestRuleContext,
  key: string | symbol,
): key is keyof JestRuleContext {
  return key in context;
}

/** `context` with `settings` replaced by the "bun:test" settings; every other property reads through. */
function withBunTestSettings(context: JestRuleContext): JestRuleContext {
  return new Proxy(context, {
    get(target, key) {
      if (key === "settings") return bunTestSettings;

      return isContextKey(target, key) ? target[key] : undefined;
    },
  });
}

const rules: Record<string, JestRule> = {};

for (const [name, rule] of Object.entries(jest.rules)) {
  rules[name] = { ...rule, create: (context) => rule.create(withBunTestSettings(context)) };
}

/** eslint-plugin-jest's rules under the plugin name `jest-bun`, each reading "bun:test" as the test module. */
const jestBunPlugin = { meta: { name: "jest-bun" }, rules };

export default jestBunPlugin;
