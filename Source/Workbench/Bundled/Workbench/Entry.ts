/**
 * # Sky/Source/Workbench/Bundled/Workbench/Entry.ts: Rollup graph root for the bundled base workbench module.
 *
 * ## Contract
 *
 * - Defines `globalThis.__name` only when it is not already a function; the polyfill sets `name` via `Object.defineProperty`.
 * - Fills `globalThis._VSCODE_FILE_ROOT` with the module URL and `globalThis._VSCODE_PRODUCT_JSON` with `{}` only when unset (`??=`).
 * - Marks `land:bundled:workbench:start`, imports `@codeeditorland/rest/.../out/vs/workbench/browser/workbench.js`, then marks `land:bundled:workbench:imported` and measures `land:bundled:workbench:import`.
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

performance.mark("land:bundled:workbench:start");

await import("@codeeditorland/rest/Target/Microsoft/VSCode/out/vs/workbench/browser/workbench.js");

performance.mark("land:bundled:workbench:imported");

performance.measure(
	"land:bundled:workbench:import",

	"land:bundled:workbench:start",

	"land:bundled:workbench:imported",
);

export default {};
