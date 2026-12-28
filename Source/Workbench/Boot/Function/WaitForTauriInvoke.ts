/**
 * # Sky/Source/Workbench/Boot/Function/WaitForTauriInvoke.ts: polls `TauriInvoke()` until the bridge appears or the budget expires.
 *
 * @module Workbench/Boot/Function/WaitForTauriInvoke
 */

import TauriInvoke from "../../../Function/Polyfill/Tauri/Function/TauriInvoke.js";

import {
	Sleep,
	SystemClock,
	type Clock,
} from "@codeeditorland/common/Target/Function/Clock.js";

import { ResolveOperationClass } from "@codeeditorland/common/Generated/DecisionPolicy/DecisionPolicy.js";

import type InvokeFn from "../Type/InvokeFn.js";

declare const __LAND_TAURI__: boolean | undefined;

/** Poll `TauriInvoke()` until the bridge appears or the budget expires. */
export default async (
	TimeoutMs = ResolveOperationClass("Boot.ServiceReadiness")
		.TimeoutMilliseconds,

	IntervalMs = 25,

	Clock: Clock = SystemClock,
): Promise<InvokeFn | undefined> => {

	// Non-Tauri builds have no bridge to wait for: resolve immediately instead
	// of polling for the whole timeout budget.
	if (typeof __LAND_TAURI__ !== "undefined" && !__LAND_TAURI__) {
		return undefined;
	}

	let Call = TauriInvoke();

	if (Call) return Call;

	const Start = Clock.Uptime();

	while (!Call) {
		if (Clock.Uptime() - Start >= TimeoutMs) break;

		const Slept = await Sleep(Clock, IntervalMs);

		if (Slept !== "Elapsed") break;

		Call = TauriInvoke();
	}

	return Call;
};
