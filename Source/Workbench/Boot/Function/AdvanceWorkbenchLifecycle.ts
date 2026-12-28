/**
 * # Sky/Source/Workbench/Boot/Function/AdvanceWorkbenchLifecycle.ts: advances Mountain's lifecycle phases.
 *
 * @module Workbench/Boot/Function/AdvanceWorkbenchLifecycle
 */

import InstallWorkbenchHost from "./InstallWorkbenchHost.js";

import {
	ScheduleTimeout,
	SystemClock,
	type Clock,
} from "@codeeditorland/common/Target/Function/Clock.js";

import { ResolveOperationClass } from "@codeeditorland/common/Generated/DecisionPolicy/DecisionPolicy.js";

import Mark from "./Mark.js";

import WaitForHostInvoke from "./WaitForHostInvoke.js";

/**
 * Advance Mountain's lifecycle to Restored (3) and Eventually (4) once the
 * route-selected host invoke is available. No-op when no host is available.
 */
export default async (
	Tag: string,

	TimeoutMs = ResolveOperationClass("Boot.ServiceReadiness")
		.TimeoutMilliseconds,

	Clock: Clock = SystemClock,
): Promise<void> => {

	await InstallWorkbenchHost();

	const Invoke = await WaitForHostInvoke(TimeoutMs, 25, Clock);

	if (typeof Invoke !== "function") return;

	const Advance = async (Phase: number): Promise<void> => {
		try {
			const Response = await Invoke("MountainIPCInvoke", {
				method: "lifecycle:advancePhase",

				params: [Phase],
			});

			if (
				typeof Response === "number" &&
				Number.isFinite(Response) &&
				Response >= Phase
			) {
				Mark(
					Tag,

					Phase === 3 ? "phase:restored" : "phase:eventually",
				);
			}
		} catch {
			/* Mountain's fallback timers still advance the phase */
		}
	};

	await Advance(3);

	ScheduleTimeout(
		Clock,

		() => {
			void Advance(4);
		},

		1500,
	);
};
