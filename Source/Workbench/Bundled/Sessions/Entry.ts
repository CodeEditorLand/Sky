/**
 * Bundled Sessions workbench entry - Rollup graph root.
 *
 * Counterpart to Bundled/Electron/Entry.ts targeting the Sessions
 * workbench shape at `out/vs/sessions/browser/workbench.js` inside the tree
 * Rest produced. The path is verified against that tree rather than assumed:
 * `sessions/browser/workbench.js` is present, so the target is not a guess.
 */

if (
	typeof (globalThis as never as { __name?: unknown }).__name !== "function"
) {

	(globalThis as never as { __name: unknown }).__name = (
		Target: object,

		Value: string,
	) => {
		Object.defineProperty(Target, "name", {
			value: Value,
			configurable: true,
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
