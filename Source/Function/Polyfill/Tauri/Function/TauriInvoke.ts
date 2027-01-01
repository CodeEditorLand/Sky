/**
 * # Sky/Source/Function/Polyfill/Tauri/Function/TauriInvoke.ts: one accessor for Tauri's `invoke`.
 *
 * @module Function/Polyfill/Tauri/Function/TauriInvoke
 *
 * ## Contract
 *
 * - Returns the first function found among `__TAURI_INTERNALS__.invoke`,
 *   `__TAURI__.core.invoke`, `__TAURI__.invoke` and `TAURI.invoke`, or
 *   `undefined` when `window` is absent, the build's shell is not Tauri, or
 *   none is a function.
 * - `__LAND_TAURI__` is a build-time define (`BakedRoute.Shell === "Tauri"` in
 *   `astro.config.ts`). In Browser/Node/Electron builds it is the literal
 *   `false`, so the whole window probe folds away; in Tauri builds it is `true`
 *   and the probe runs unchanged. Without the define (tests, unbundled Node
 *   imports) the probe runs unchanged.
 */

/** A Tauri invoke function: command name plus optional arguments. */
type InvokeFunction = (Command: string, Args?: unknown) => Promise<unknown>;

declare const __LAND_TAURI__: boolean | undefined;

/** The live Tauri invoke function, or undefined outside Tauri. */
export default (): InvokeFunction | undefined => {
	if (typeof window === "undefined") return undefined;

	if (typeof __LAND_TAURI__ !== "undefined" && !__LAND_TAURI__) {
		return undefined;
	}

	const Invoke =
		(
			window as unknown as {
				__TAURI_INTERNALS__?: { invoke?: InvokeFunction };
			}
		).__TAURI_INTERNALS__?.invoke ??
		window.__TAURI__?.core?.invoke ??
		window.__TAURI__?.invoke ??
		window.TAURI?.invoke;

	return typeof Invoke === "function"
		? (Invoke as InvokeFunction)
		: undefined;
};
