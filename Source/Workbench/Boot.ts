/**
 * # Sky/Source/Workbench/Boot.ts: thin router over the shared boot helpers for Sky workbench layouts.
 *
 * ## Contract
 *
 * - `WaitForTauriInvoke(TimeoutMs?, IntervalMs?) -> Promise<InvokeFn | undefined>`
 *   (from `Boot/Function/WaitForTauriInvoke.ts`): polls `TauriInvoke()` until
 *   the Tauri bridge appears or the budget expires; returns `undefined`
 *   outside Tauri.
 * - `InstallWorkbenchHost() -> Promise<void>` (from
 *   `Boot/Function/InstallWorkbenchHost.ts`): imports Sky's route-selected
 *   bridge so `globalThis.__LAND_HOST__` is installed before the workbench
 *   boots.
 * - `WaitForHostInvoke(TimeoutMs?, IntervalMs?) -> Promise<InvokeFn | undefined>`
 *   (from `Boot/Function/WaitForHostInvoke.ts`): resolves the bridge-provided
 *   host invoke; waits for Tauri globals only when the installed host is
 *   `TauriBridge`.
 * - `WaitForServices(TimeoutMs?) -> Promise<boolean>` (from
 *   `Boot/Function/WaitForServices.ts`): resolves immediately when
 *   `globalThis.__CEL_SERVICES__` is set, else resolves true on the first
 *   `cel:services-ready`/`cel:workbench-ready` event and false when the
 *   timeout expires without either.
 * - `AdvanceWorkbenchLifecycle(Tag, TimeoutMs?) -> Promise<void>` (from
 *   `Boot/Function/AdvanceWorkbenchLifecycle.ts`): installs the host seam,
 *   waits for the host invoke, invokes `MountainIPCInvoke`
 *   `lifecycle:advancePhase` with phase 3 and, 1500 ms later, phase 4; marks
 *   `land:<Tag>:phase:restored` / `land:<Tag>:phase:eventually` when Mountain
 *   reports the phase moved; no-ops when no host invoke is available.
 * - `InstallWorkbenchSkyBridge(Tag, TimeoutMs?) -> Promise<void>` (from
 *   `Boot/Function/InstallWorkbenchSkyBridge.ts`): installs the host seam,
 *   waits for the host invoke (Tauri globals only on a Tauri host) and
 *   workbench services, then calls `InstallSkyBridge()` on Tauri, gRPC and
 *   browser routes; marks `land:<Tag>:skybridge:installed`,
 *   `land:<Tag>:skybridge:error` or `land:<Tag>:skybridge:skipped` and never
 *   rejects.
 * - MUST NOT use top-level `await` (the bundler emits a top-level-await module as a zero-byte chunk; see `Electron/Wind/Preload.ts`).
 *
 * ## Limits
 *
 * - `WaitForServices` treats `cel:workbench-ready` as ready even if the accessor has not populated `__CEL_SERVICES__` yet; bridge installers resolve services lazily and the install is idempotent.
 * - A failed `lifecycle:advancePhase` is swallowed; Mountain's own 8 s / 23 s fallback timers still fire.
 * - `InstallWorkbenchSkyBridge` never reports failure to the caller; only performance marks and one `console.warn` record it.
 * - `InstallWorkbenchHost` swallows an import failure; `WaitForHostInvoke` then falls back to Tauri's accessor.
 *
 * Because: the Mountain/Electron/Bundled layouts all need the same host-seam install, host-invoke wait, service-ready wait, lifecycle advance and SkyBridge install; keeping the sequence here stops the layouts drifting apart.
 */

export { default as InstallWorkbenchHost } from "./Boot/Function/InstallWorkbenchHost.js";

export { default as WaitForTauriInvoke } from "./Boot/Function/WaitForTauriInvoke.js";

export { default as WaitForHostInvoke } from "./Boot/Function/WaitForHostInvoke.js";

export { default as WaitForServices } from "./Boot/Function/WaitForServices.js";

export { default as AdvanceWorkbenchLifecycle } from "./Boot/Function/AdvanceWorkbenchLifecycle.js";

export { default as InstallWorkbenchSkyBridge } from "./Boot/Function/InstallWorkbenchSkyBridge.js";
