/**
 * # Sky/Source/Function/Debug.ts: thin router over Sky's build-time constants and output validation.
 *
 * @module Sky/Debug
 *
 * ## Contract
 *
 * - `On` (from `Shared/Value/On.ts`): the Rust provider's `__DEV__` value.
 * - `Host` (from `Debug/Value/Host.ts`): the `HOST` env value, or
 *   `http://localhost:9999` when `On`, or `undefined`.
 * - `Link` (from `Debug/Value/Link.ts`): module ids excluded from Vite
 *   optimization (`@codeeditorland/rest`, its `vs` output, `monaco-editor`).
 * - `External` (from `Debug/Value/External.ts`): VS Code telemetry
 *   dependencies marked external in Rollup.
 * - `Static` (from `Debug/Value/Static.ts`): static-asset copy rows for the
 *   `Public` directory.
 * - `validateVSCodeOutput() -> Promise<boolean>` (from
 *   `Debug/Function/ValidateVSCodeOutput.ts`): resolves whether Rest's
 *   `workbench.js` and `browser.js` exist under the package's
 *   `Target/Microsoft/VSCode/out`.
 *
 * ## Limits
 *
 * - `validateVSCodeOutput` checks only two paths; it does not verify the whole Rest tree.
 * - `Host` stays `undefined` outside development unless `HOST` is set.
 *
 * Because: the Rest tree path goes through `@codeeditorland/rest` so validation and bundling share one declaration of where it lives.
 */

export { default as On } from "./Shared/Value/On.js";

export { default as Host } from "./Debug/Value/Host.js";

export { default as Link } from "./Debug/Value/Link.js";

export { default as External } from "./Debug/Value/External.js";

export { default as Static } from "./Debug/Value/Static.js";

export { default as validateVSCodeOutput } from "./Debug/Function/ValidateVSCodeOutput.js";
