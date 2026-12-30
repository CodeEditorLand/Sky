/**
 * # Sky/Source/Workbench/Boot/Function/WaitForServices.ts: waits for the workbench services to be exposed.
 *
 * @module Workbench/Boot/Function/WaitForServices
 */

import { ResolveOperationClass } from "@codeeditorland/common/Generated/DecisionPolicy/DecisionPolicy.js";

import {
	ScheduleTimeout,
	SystemClock,
	type Clock,
	type Timer,
} from "@codeeditorland/common/Target/Function/Clock.js";

import { ReadCelService } from "../../../Function/Sky/Bridge/Services.Registry.js";

/**
 * Wait until the workbench services are exposed (`__CEL_SERVICES__` or the
 * `cel:services-ready` / `cel:workbench-ready` event), or the timeout expires.
 */
export default (
	TimeoutMs = ResolveOperationClass("Boot.ServiceReadiness")
		.TimeoutMilliseconds,

	Clock: Clock = SystemClock,
): Promise<boolean> => {

	/** Whether the workbench accessor has populated the service bag. */
	const ServicesReady = (): boolean => {
		try {
			return ReadCelService() !== undefined;
		} catch {
			return false;
		}
	};

	if (ServicesReady()) return Promise.resolve(true);

	if (typeof window === "undefined") return Promise.resolve(false);

	return new Promise<boolean>((Resolve) => {
		let Settled = false;

		let Timer: Timer | undefined;

		const Finish = (Ready: boolean): void => {
			if (Settled) return;

			Settled = true;

			Timer?.Cancel();

			window.removeEventListener("cel:services-ready", OnReady);

			window.removeEventListener("cel:workbench-ready", OnReady);

			Resolve(Ready);
		};

		const OnReady = (): void => Finish(true);

		window.addEventListener("cel:services-ready", OnReady, { once: true });

		window.addEventListener("cel:workbench-ready", OnReady, { once: true });

		Timer = ScheduleTimeout(
			Clock,

			() => Finish(ServicesReady()),

			TimeoutMs,
		);
	});
};
