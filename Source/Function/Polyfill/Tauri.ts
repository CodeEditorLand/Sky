/**
 * @module Function/Polyfill/Tauri
 * @description
 * One accessor for Tauri's `invoke` (2.x `core.invoke`, 1.x `invoke`, global
 * fallback). Every Sky polyfill that calls a Tauri command reads it from here
 * instead of repeating the lookup chain.
 */

type InvokeFn = (Command: string, Args?: unknown) => Promise<unknown>;

/** The live Tauri invoke function, or undefined outside Tauri. */
export function TauriInvoke(): InvokeFn | undefined {
	if (typeof window === "undefined") return undefined;

	const Internals = (
		window as unknown as {
			__TAURI_INTERNALS__?: { invoke?: InvokeFn };
		}
	).__TAURI_INTERNALS__;

	const Invoke =
		Internals?.invoke ??
		window.__TAURI__?.core?.invoke ??
		window.__TAURI__?.invoke ??
		window.TAURI?.invoke;

	return typeof Invoke === "function" ? (Invoke as InvokeFn) : undefined;
}

/**
 * Invoke a Tauri command (or a `prefix:method` Mountain wire through
 * `MountainIPCInvoke`).
 */
export async function Invoke<T>(
	Command: string,
	Args: unknown = {},
): Promise<T> {
	const Call = TauriInvoke();

	if (!Call) {
		throw new Error(`Tauri invoke not available for command: ${Command}`);
	}

	if (Command.includes(":")) {
		return (await Call("MountainIPCInvoke", {
			method: Command,
			params: Args,
		})) as T;
	}

	return (await Call(Command, Args)) as T;
}

/** Invoke one Mountain method with its positional parameter array. */
export async function InvokeMountain<T>(
	Method: string,
	Parameters: unknown[],
): Promise<T> {
	const Call = TauriInvoke();

	if (!Call) {
		throw new Error(`Tauri invoke not available for method: ${Method}`);
	}

	return (await Call("MountainIPCInvoke", {
		method: Method,
		params: Parameters,
	})) as T;
}

export default Invoke;
