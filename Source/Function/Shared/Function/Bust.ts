/**
 * # Sky/Source/Function/Shared/Function/Bust.ts: cache-busting URL helper for Sky assets.
 *
 * @module Function/Shared/Function/Bust
 */

import { SystemClock } from "@codeeditorland/common/Target/Function/Clock.js";

import On from "../Value/On.js";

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
export default (Base: string): string => {
	// Cache-busting is a development affordance. A Release build must produce
	// the same HTML from the same inputs, so the timestamp is omitted and the
	// URL is returned unchanged. A content-addressed `?Revision=<digest>`
	// belongs to the artifact manifest, not to a clock read here.
	if (!On) return Base;

	return `${Base}${Base.includes("?") ? "&" : "?"}Time=${encodeURIComponent(SystemClock.WallMillis())}`;
};
