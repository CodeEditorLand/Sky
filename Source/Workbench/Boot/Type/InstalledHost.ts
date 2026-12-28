/**
 * # Sky/Source/Workbench/Boot/Type/InstalledHost.ts: the bridge-installed host object.
 *
 * @module Workbench/Boot/Type/InstalledHost
 */

import type InvokeFn from "./InvokeFn.js";

/** The bridge-installed host object (`globalThis.__LAND_HOST__`). */
export default interface InstalledHost {

	/** `TauriBridge`, `gRPCBridge` or `BrowserBridge`. */
	readonly Kind?: string;

	/** The host's invoke port. */
	readonly Invoke?: InvokeFn;
}
