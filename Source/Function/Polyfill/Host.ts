/**
 * # Element/Sky/Source/Function/Polyfill/Host.ts: thin router over the route-selected host invoke accessor.
 *
 * @module Function/Polyfill/Host
 *
 * ## Contract
 *
 * - `HostInvoke() -> HostInvokeFunction | undefined` (from
 *   `Host/Function/HostInvoke.ts`): returns the bridge-installed host's
 *   `Invoke` port (`globalThis.__LAND_HOST__?.Invoke`) when present,
 *   otherwise the Tauri invoke accessor (`Tauri/Function/TauriInvoke.ts`).
 * - The returned function keeps the host object as its receiver, so a host
 *   whose `Invoke` reads `this` still works.
 *
 * ## Limits
 *
 * - Reads `__LAND_HOST__` at call time; a page that never installs the Sky
 *   bridge falls back to Tauri.
 * - Covers the invoke port only; event subscriptions go through
 *   `Renderer.Listen` in `Sky/Bridge/Function/InstallSkyBridge.ts`.
 */

export type { default as HostInvokeFunction } from "./Host/Type/HostInvokeFn.js";

export { default as HostInvoke } from "./Host/Function/HostInvoke.js";
