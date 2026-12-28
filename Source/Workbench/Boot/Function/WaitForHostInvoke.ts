/**
 * # Sky/Source/Workbench/Boot/Function/WaitForHostInvoke.ts: waits for the bridge-provided host invoke.
 *
 * @module Workbench/Boot/Function/WaitForHostInvoke
 */

import TauriInvoke from "../../../Function/Polyfill/Tauri/Function/TauriInvoke.js";

import {
	Sleep,
	SystemClock,
	type Clock,
} from "@codeeditorland/common/Target/Function/Clock.js";

import { ResolveOperationClass } from "@codeeditorland/common/Generated/DecisionPolicy/DecisionPolicy.js";

import type InvokeFn from "../Type/InvokeFn.js";

import ResolveInstalledHost from "./ResolveInstalledHost.js";

import WaitForTauriInvoke from "./WaitForTauriInvoke.js";

/**
 * Wait for the host invoke: a Tauri host still waits for Tauri's globals, while
 * a gRPC/browser host answers immediately (its client is created lazily).
 */
export default async (
	TimeoutMs = ResolveOperationClass("Boot.ServiceReadiness")
		.TimeoutMilliseconds,

	IntervalMs = 25,

	Clock: Clock = SystemClock,
): Promise<InvokeFn | undefined> => {

	/** The host invoke, falling back to Tauri only when no host was installed. */
	const HostInvoke = (): InvokeFn | undefined => {
		const Host = ResolveInstalledHost();

		if (Host && typeof Host.Invoke === "function") {
			const Invoke = Host.Invoke.bind(Host);

			return (Command: string, Args?: unknown) => Invoke(Command, Args);
		}

		return TauriInvoke();
	};

	const Host = ResolveInstalledHost();

	if (Host?.Kind === "TauriBridge") {
		if (
			!(await WaitForTauriInvoke(TimeoutMs, IntervalMs, Clock)) ||
			typeof Host.Invoke !== "function"
		)

			return undefined;

		const Invoke = Host.Invoke.bind(Host);

		return (Command: string, Args?: unknown) => Invoke(Command, Args);
	}

	let Call = HostInvoke();

	if (Call) return Call;

	const Start = Clock.Uptime();

	while (!Call) {
		if (Clock.Uptime() - Start >= TimeoutMs) break;

		const Slept = await Sleep(Clock, IntervalMs);

		if (Slept !== "Elapsed") break;

		Call = HostInvoke();
	}

	return Call;
};
