// The config entry: the six layers and the plugin-free fallback. It reaches no plugin module and imports no package
// at runtime, so a config that imports it loads even when the JS plugins cannot.
export { antiSlop } from "./configs/anti-slop.ts";

export { base } from "./configs/base.ts";

export { bunTest } from "./configs/bun-test.ts";

export { react } from "./configs/react.ts";

export { sonarjs } from "./configs/sonarjs.ts";

export { unicornJs } from "./configs/unicorn-js.ts";

export { withoutJsPlugins } from "./configs/without-js-plugins.ts";
