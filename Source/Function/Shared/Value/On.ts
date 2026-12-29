import { ReadEnvironmentText } from "@codeeditorland/common/Generated/EnvironmentRegistry/Reader.js";

/**
 * # Sky/Source/Function/Shared/Value/On.ts: development/debug flag from the build's `__DEV__` define.
 *
 * @module Function/Shared/Value/On
 *
 * ## Contract
 *
 * - `On`: `true` for development/debug builds, `false` for release builds. The
 *   bundler's compile-time `__DEV__` define (resolved by `ResolveDefines` from
 *   `Common/.../Build/Define`) is the primary source, so every `On` branch in a
 *   built page/component folds to a literal and the process-environment fallback is
 *   dead-code eliminated.
 * - When the module is evaluated in Node without the define (Astro config load,
 *   unit tests), `On` falls back to `__DEV__ === "true"` in the process environment, the
 *   value Maintain's Pages provider exports to the build.
 */

declare const __DEV__: boolean | undefined;

/** Development/debug flag from the build's `__DEV__` define. */
const On: boolean =
	typeof __DEV__ !== "undefined"
		? __DEV__
		: ReadEnvironmentText("__DEV__") === "true";

export default On;
