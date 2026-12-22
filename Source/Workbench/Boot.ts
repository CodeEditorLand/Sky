/**
 * # Sky/Source/Workbench/Boot.ts: shared boot helpers for Sky workbench layouts.
 *
 * ## Contract
 *
 * - `WaitForTauriInvoke(TimeoutMs?, IntervalMs?) -> Promise<InvokeFn | undefined>`: polls `TauriInvoke()` until the Tauri bridge appears or the budget expires; returns `undefined` outside Tauri.
 * - `WaitForServices(TimeoutMs?) -> Promise<boolean>`: resolves immediately when `globalThis.__CEL_SERVICES__` is set, else resolves true on the first `cel:services-ready`/`cel:workbench-ready` event and false when the timeout expires without either.
 * - `AdvanceWorkbenchLifecycle(Tag, TimeoutMs?) -> Promise<void>`: waits for Tauri invoke, invokes `MountainIPCInvoke` `lifecycle:advancePhase` with phase 3 and, 1500 ms later, phase 4; marks `land:<Tag>:phase:restored` / `land:<Tag>:phase:eventually` when Mountain reports the phase moved; no-ops outside Tauri.
 * - `InstallWorkbenchSkyBridge(Tag, TimeoutMs?) -> Promise<void>`: waits for Tauri invoke and workbench services, then calls `InstallSkyBridge()`; marks `land:<Tag>:skybridge:installed`, `land:<Tag>:skybridge:error` or `land:<Tag>:skybridge:skipped` and never rejects.
 * - MUST NOT use top-level `await` (the bundler emits a top-level-await module as a zero-byte chunk; see `Electron/Wind/Preload.ts`).
 *
 * ## Limits
 *
 * - `WaitForServices` treats `cel:workbench-ready` as ready even if the accessor has not populated `__CEL_SERVICES__` yet; bridge installers resolve services lazily and the install is idempotent.
 * - A failed `lifecycle:advancePhase` is swallowed; Mountain's own 8 s / 23 s fallback timers still fire.
 * - `InstallWorkbenchSkyBridge` never reports failure to the caller; only performance marks and one `console.warn` record it.
 *
 * Because: the Mountain/Electron/Bundled layouts all need the same Tauri-invoke wait, service-ready wait, lifecycle advance and SkyBridge install; keeping the sequence here stops the layouts drifting apart.
 */

import { TauriInvoke } from "../Function/Polyfill/Tauri.js";

/** A Tauri invoke function: command name plus optional arguments. */
type InvokeFn = (Command: string, Args?: unknown) => Promise<unknown>;

/** Record one `land:<Tag>:<Suffix>` performance mark, ignoring failures. */
const Mark = (Tag: string, Suffix: string): void => {

	try {
		performance.mark(`land:${Tag}:${Suffix}`);
	} catch {
		/* performance may be unavailable in a headless test */
	}
};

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

/** Poll `TauriInvoke()` until the bridge appears or the budget expires. */
export async function WaitForTauriInvoke(
	TimeoutMs = 5000,

	IntervalMs = 25,
): Promise<InvokeFn | undefined> {

	let Call = TauriInvoke();

	if (Call) return Call;

	const Start =
		typeof performance !== "undefined" ? performance.now() : Date.now();

	while (!Call) {
		const Now =
			typeof performance !== "undefined" ? performance.now() : Date.now();

		if (Now - Start >= TimeoutMs) break;

		await new Promise<void>((Resolve) => setTimeout(Resolve, IntervalMs));

		Call = TauriInvoke();
	}

	return Call;
}

/**
 * Wait until the workbench services are exposed (`__CEL_SERVICES__` or the
 * `cel:services-ready` / `cel:workbench-ready` event), or the timeout expires.
 */
export function WaitForServices(TimeoutMs = 5000): Promise<boolean> {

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
}

/**
 * Advance Mountain's lifecycle to Restored (3) and Eventually (4) once the
 * Tauri bridge is available. No-op outside Tauri.
 */
export async function AdvanceWorkbenchLifecycle(
	Tag: string,

	TimeoutMs = 5000,
): Promise<void> {

	const Invoke = await WaitForTauriInvoke(TimeoutMs);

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

	setTimeout(() => {
		void Advance(4);
	}, 1500);
}

/**
 * Install SkyBridge after the workbench has services. Waits for the Tauri
 * invoke bridge and `__CEL_SERVICES__` (with a timeout fallback), marks the
 * outcome and never rejects.
 */
export async function InstallWorkbenchSkyBridge(
	Tag: string,

	TimeoutMs = 5000,
): Promise<void> {

	const Invoke = await WaitForTauriInvoke(TimeoutMs);

	if (typeof Invoke !== "function") {
		Mark(Tag, "skybridge:skipped");

		return;
	}

	await WaitForServices(TimeoutMs);

	try {
		const { InstallSkyBridge } =
			await import("../Function/Sky/Bridge.js");

		await InstallSkyBridge();

		Mark(Tag, "skybridge:installed");
	} catch (Error) {
		Mark(Tag, "skybridge:error");

		try {
			console.warn(`[${Tag}] InstallSkyBridge failed:`, Error);
		} catch {
			/* console may be replaced */
		}
	}
}
