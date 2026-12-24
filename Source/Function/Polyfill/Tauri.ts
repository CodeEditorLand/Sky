/**
 * # Element/Sky/Source/Function/Polyfill/Tauri.ts: thin router over Tauri's `invoke` accessor and call helpers.
 *
 * @module Function/Polyfill/Tauri
 *
 * ## Contract
 *
 * - `TauriInvoke() -> InvokeFn | undefined` (from
 *   `Tauri/Function/TauriInvoke.ts`): returns the first function found among
 *   `__TAURI_INTERNALS__.invoke`, `__TAURI__.core.invoke`,
 *   `__TAURI__.invoke` and `TAURI.invoke`, or `undefined` when `window` is
 *   absent or none is a function.
 * - `Invoke(<Command>, <Args>?) -> Promise<T>` (from
 *   `Tauri/Function/Invoke.ts`): calls `<Command>` with `<Args>`, or wraps a
 *   `prefix:method` command as `MountainIPCInvoke({ method: <Command>,
 *   params: <Args> })`.
 * - `InvokeMountain(<Method>, <Parameters>) -> Promise<T>` (from
 *   `Tauri/Function/InvokeMountain.ts`): calls `MountainIPCInvoke({ method:
 *   <Method>, params: <Parameters> })`.
 * - Refuses to invoke without a Tauri runtime: throws `Error("Tauri invoke not
 *   available for command: <Command>")` or `Error("Tauri invoke not available
 *   for method: <Method>")` (mechanism: the `TauriInvoke()` check).
 *
 * ## Limits
 *
 * - `Invoke` passes `<Args>` through unchanged: as the argument object for a direct command, as `params` for a Mountain wire.
 */

export { default as TauriInvoke } from "./Tauri/Function/TauriInvoke.js";

export { default as Invoke } from "./Tauri/Function/Invoke.js";

export { default as InvokeMountain } from "./Tauri/Function/InvokeMountain.js";
