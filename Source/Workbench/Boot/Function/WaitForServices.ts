/**
 * # Sky/Source/Workbench/Boot/Function/WaitForServices.ts: waits for the workbench services to be exposed.
 *
 * @module Workbench/Boot/Function/WaitForServices
 */

/**
 * Wait until the workbench services are exposed (`__CEL_SERVICES__` or the
 * `cel:services-ready` / `cel:workbench-ready` event), or the timeout expires.
 */
export default (TimeoutMs = 5000): Promise<boolean> => {

	/** Whether the workbench accessor has populated the service bag. */
	const ServicesReady = (): boolean => {
		try {
			return (
				(globalThis as unknown as { __CEL_SERVICES__?: unknown })
					.__CEL_SERVICES__ !== undefined
			);
		} catch {
			return false;
		}
	};

	if (ServicesReady()) return Promise.resolve(true);

	if (typeof window === "undefined") return Promise.resolve(false);

	return new Promise<boolean>((Resolve) => {
		let Settled = false;

		let Timer: ReturnType<typeof setTimeout> | undefined;

		const Finish = (Ready: boolean): void => {
			if (Settled) return;

			Settled = true;

			if (Timer !== undefined) clearTimeout(Timer);

			window.removeEventListener("cel:services-ready", OnReady);

			window.removeEventListener("cel:workbench-ready", OnReady);

			Resolve(Ready);
		};

		const OnReady = (): void => Finish(true);

		window.addEventListener("cel:services-ready", OnReady, { once: true });

		window.addEventListener("cel:workbench-ready", OnReady, { once: true });

		Timer = setTimeout(() => Finish(ServicesReady()), TimeoutMs);
	});
};
