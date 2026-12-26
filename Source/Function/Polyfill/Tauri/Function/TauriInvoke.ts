/**
 * # Sky/Source/Function/Polyfill/Tauri/Function/TauriInvoke.ts: one accessor for Tauri's `invoke`.
 *
 * @module Function/Polyfill/Tauri/Function/TauriInvoke
 */

/** A Tauri invoke function: command name plus optional arguments. */
type InvokeFn = (Command: string, Args?: unknown) => Promise<unknown>;

/** The live Tauri invoke function, or undefined outside Tauri. */
export default (): InvokeFn | undefined => {

	if (typeof window === "undefined") return undefined;

	const Invoke =
		(
			window as unknown as {
				__TAURI_INTERNALS__?: { invoke?: InvokeFn };
			}
		).__TAURI_INTERNALS__?.invoke ??
		window.__TAURI__?.core?.invoke ??
		window.__TAURI__?.invoke ??
		window.TAURI?.invoke;

	return typeof Invoke === "function" ? (Invoke as InvokeFn) : undefined;
};
