/**
 * # Sky/Source/Function/Shared.ts: thin router over the shared Sky constants.
 *
 * @module Sky/Shared
 *
 * ## Contract
 *
 * - `On` (from `Shared/Value/On.ts`): the Rust provider's `__DEV__` value.
 * - `Bust(<Base>) -> <Output>` (from `Shared/Function/Bust.ts`): returns
 *   `<Base>` unchanged when `!On`; otherwise appends `Time=<now>` using `&`
 *   when `<Base>` already has a query and `?` otherwise.
 *
 * ## Limits
 *
 * - `Bust` produces a different URL on every call in development; it does not content-address assets.
 * - Nothing at this level verifies that the returned URL exists.
 */

export { default as On } from "./Shared/Value/On.js";

export { default as Bust } from "./Shared/Function/Bust.js";
