/**
 * # Sky/Source/Workbench/Bundled/Sessions/Entry.ts: Rollup graph root for the bundled Sessions workbench.
 *
 * ## Contract
 *
 * - Defines `globalThis.__name` only when it is not already a function; the polyfill sets `name` via `Object.defineProperty`.
 * - Fills `globalThis._VSCODE_FILE_ROOT` with the module URL and `globalThis._VSCODE_PRODUCT_JSON` with `{}` only when unset (`??=`).
 * - Marks `land:bundled:sessions:start`, imports `@codeeditorland/rest/.../out/vs/sessions/browser/workbench.js`, then marks `land:bundled:sessions:imported` and measures `land:bundled:sessions:import`.
 * - Default-exports `{}`.
 *
 * ## Limits
 *
 * - Does not await workbench readiness or catch import failure; a rejected import fails the module.
 * - Does not populate `_VSCODE_PRODUCT_JSON`; an existing value is left untouched.
 */

if (
	typeof (globalThis as never as { __name?: unknown }).__name !== "function"
) {

	(globalThis as never as { __name: unknown }).__name = (
		Target: object,

		Value: string,
	) => {
		Object.defineProperty(Target, "name", {
			configurable: true,
			value: Value,
		});

		return Target;
	};
}

(globalThis as never as { _VSCODE_FILE_ROOT?: string })._VSCODE_FILE_ROOT ??=
	new URL("./", import.meta.url).href;

(
	globalThis as never as { _VSCODE_PRODUCT_JSON?: object }
)._VSCODE_PRODUCT_JSON ??= {};

performance.mark("land:bundled:sessions:start");

await import("@codeeditorland/rest/Target/Microsoft/VSCode/out/vs/sessions/browser/workbench.js");

performance.mark("land:bundled:sessions:imported");

performance.measure(
	"land:bundled:sessions:import",

	"land:bundled:sessions:start",

	"land:bundled:sessions:imported",
);

export default {};
