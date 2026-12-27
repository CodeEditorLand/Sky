/**
 * # Sky/Source/Workbench/Boot/Function/WaitForTauriInvoke.ts: polls `TauriInvoke()` until the bridge appears or the budget expires.
 *
 * @module Workbench/Boot/Function/WaitForTauriInvoke
 */

import TauriInvoke from "../../../Function/Polyfill/Tauri/Function/TauriInvoke.js";

import type InvokeFn from "../Type/InvokeFn.js";

declare const __LAND_TAURI__: boolean | undefined;

/** Poll `TauriInvoke()` until the bridge appears or the budget expires. */
export default async (
	TimeoutMs = 5000,

	IntervalMs = 25,
): Promise<InvokeFn | undefined> => {
	// Non-Tauri builds have no bridge to wait for: resolve immediately instead
	// of polling for the whole timeout budget.
	if (typeof __LAND_TAURI__ !== "undefined" && !__LAND_TAURI__) {
		return undefined;
	}

	let Call = TauriInvoke();

	if (Call) return Call;

	const Start =
		typeof performance !== "undefined" ? performance.now() : Date.now();

	while (!Call) {
		if (
			(typeof performance !== "undefined"
				? performance.now()
				: Date.now()) -
				Start >=
			TimeoutMs
		)
			break;

		await new Promise<void>((Resolve) => setTimeout(Resolve, IntervalMs));

		Call = TauriInvoke();
	}

	return Call;
};
