/**
 * # Sky/Source/Function/Shared/Value/On.ts: development/debug flag from the Rust provider's `__DEV__`.
 *
 * @module Function/Shared/Value/On
 */

/** Development/debug flag from the Rust provider's `__DEV__`. */
const On = process.env["__DEV__"] === "true";

export default On;
