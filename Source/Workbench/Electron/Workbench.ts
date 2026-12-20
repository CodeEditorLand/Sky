/**
 * # Sky/Source/Workbench/Electron/Workbench.ts: loads the Electron workbench bundle after installing webview polyfills.
 *
 * ## Contract
 *
 * - Installs `requestIdleCallback` (a `setTimeout` shim using `Options?.timeout ?? 1`), `cancelIdleCallback`, `queryLocalFonts` (resolves `[]`) and `__name` only when each is missing.
 * - Replaces `globalThis.Blob` with `PatchedBlob`, which for `type === "application/javascript"` blobs whose first part is a string rewrites `vscode-file://vscode-app/Static/Application/out/` and `vscode-file://vscode-app/` to `${window.location.origin}/...` and prepends a `__name` shim; every other blob is passed through to the original constructor.
 * - Marks `land:workbench:start`, imports `/Static/Application/vs/code/electron-browser/workbench/workbench.js` with `@vite-ignore`, marks `land:workbench:imported` and measures `land:workbench:import`.
 * - Schedules `land:workbench:check:<Delay>ms` marks at 2000, 5000, 10000 and 20000 ms with `detail.rendered` set from `document.querySelector(".monaco-workbench")`.
 * - Default-exports `{}`.
 *
 * ## Limits
 *
 * - Does not write to `console.*`; an import failure only marks `land:workbench:error` and skips the render checks.
 * - Does not await the render checks or the workbench mount.
 * - Blob rewriting applies only when the first part is a string and `Options.type` is exactly `application/javascript`; the original `Blob` is not restored.
 */

// WKWebView polyfills: requestIdleCallback, queryLocalFonts, __name.
if (typeof window.requestIdleCallback !== "function") {

	(window as any).requestIdleCallback = (
		Callback: IdleRequestCallback,

		Options?: IdleRequestOptions,
	): number => {
		const Timeout = Options?.timeout ?? 1;

		const Start = Date.now();

		return setTimeout(() => {
			Callback({
				didTimeout: Timeout <= 0,
				timeRemaining: () =>
					Math.max(0, Timeout - (Date.now() - Start)),
			});
		}, Timeout) as unknown as number;
	};
}

if (typeof window.cancelIdleCallback !== "function") {

	(window as any).cancelIdleCallback = (Id: number): void => {
		clearTimeout(Id);
	};
}

if (typeof (window as any).queryLocalFonts !== "function") {

	(window as any).queryLocalFonts = () => Promise.resolve([]);
}

if (typeof (globalThis as any).__name !== "function") {

	(globalThis as any).__name = (Target: any, Value: string) => {
		Object.defineProperty(Target, "name", {
			configurable: true,
			value: Value,
		});

		return Target;
	};
}

// Blob patch: inject __name + rewrite vscode-file:// URLs to the page origin in worker blobs.
{

	const OriginalBlob = globalThis.Blob;

	const NameShim =
		"var __defProp=Object.defineProperty;var __name=(t,v)=>__defProp(t,'name',{value:v,configurable:true});\n";

	const Origin = window.location.origin;

	(globalThis as any).Blob = function PatchedBlob(
		Parts?: BlobPart[],

		Options?: BlobPropertyBag,
	) {
		if (
			Options?.type === "application/javascript" &&
			Parts?.length &&
			typeof Parts[0] === "string"
		) {
			Parts = Parts.map((Part) => {
				if (typeof Part !== "string") return Part;

				let Rewritten = Part.replace(
					/vscode-file:\/\/vscode-app\/Static\/Application\/out\//g,

					`${Origin}/Static/Application/`,
				);

				Rewritten = Rewritten.replace(
					/vscode-file:\/\/vscode-app\//g,

					`${Origin}/`,
				);

				return Rewritten;
			});

			Parts = [NameShim, ...Parts];
		}

		return new OriginalBlob(Parts, Options);
	} as unknown as typeof Blob;

	(globalThis as any).Blob.prototype = OriginalBlob.prototype;
}

try {

	performance.mark("land:workbench:start");

	const WorkbenchURL =
		"/Static/Application/vs/code/electron-browser/workbench/workbench.js";

	await import(/* @vite-ignore */ WorkbenchURL);

	performance.mark("land:workbench:imported");

	performance.measure(
		"land:workbench:import",

		"land:workbench:start",

		"land:workbench:imported",
	);

	// Diagnostic: poll for workbench render state via performance marks.
	const CheckIntervals = [2000, 5000, 10000, 20000];

	for (const Delay of CheckIntervals) {
		setTimeout(() => {
			const HasWorkbench = !!document.querySelector(".monaco-workbench");

			performance.mark(`land:workbench:check:${Delay}ms`, {
				detail: { rendered: HasWorkbench },
			});
		}, Delay);
	}
} catch {

	performance.mark("land:workbench:error");
}

export default {};
