/**
 * # Sky/Source/Function/Shared.ts: shared Sky constants for Astro components
 *
 * @module Sky/Shared
 *
 * ## Contract
 *
 * - `On`: the Rust provider's `__DEV__` value when present, else `true` when
 *   `NODE_ENV === "development"` or `TAURI_ENV_DEBUG === "true"`.
 * - `Bust(<Base>) -> <Output>`: returns `<Base>` unchanged when `!On`; otherwise appends `Time=<now>` using `&` when `<Base>` already has a query and `?` otherwise.
 *
 * ## Limits
 *
 * - `Bust` produces a different URL on every call in development; it does not content-address assets.
 * - Nothing at this level verifies that the returned URL exists.
 */

/**
 * Development/debug flag: true when `NODE_ENV` is `development` or
 * `TAURI_ENV_DEBUG` is `"true"`.
 */
export const On =
	process.env["__DEV__"] !== undefined
		? process.env["__DEV__"] === "true"
		: process.env["NODE_ENV"] === "development" ||
			process.env["TAURI_ENV_DEBUG"] === "true";

/**
 * Append a cache-busting `Time` query parameter when `On` is true.
 *
 * @param Base - The base URL or path
 * @returns `Base` unchanged in release builds; otherwise with `Time=<now>`
 *
 * @example
 * Bust("/Static/Application/vs/workbench.js")
 * // Returns: "/Static/Application/vs/workbench.js?Time=1234567890"
 */
export const Bust = (Base: string): string => {
	// Cache-busting is a development affordance. A Release build must produce
	// the same HTML from the same inputs, so the timestamp is omitted and the
	// URL is returned unchanged. A content-addressed `?Revision=<digest>`
	// belongs to the artifact manifest, not to a clock read here.
	if (!On) return Base;

	return `${Base}${Base.includes("?") ? "&" : "?"}Time=${encodeURIComponent(Date.now())}`;
};
