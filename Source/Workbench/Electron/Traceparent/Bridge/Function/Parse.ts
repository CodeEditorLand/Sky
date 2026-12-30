/**
 * # Sky/Source/Workbench/Electron/Traceparent/Bridge/Function/Parse.ts: parses a W3C traceparent header.
 *
 * @module Traceparent/Bridge/Function/Parse
 */

import type TraceContext from "../Type/TraceContext.js";

import Version from "../Value/Version.js";

/** Parse a traceparent header; returns `undefined` for any shape other than `00-<32 hex>-<16 hex>-<flags>`. */
export default (Header: string): TraceContext | undefined => {

	const Parts = Header.split("-");

	if (Parts.length !== 4) return undefined;

	if (Parts[0] !== Version) return undefined;

	if (!/^[0-9a-f]{32}$/.test(Parts[1]!)) return undefined;

	if (!/^[0-9a-f]{16}$/.test(Parts[2]!)) return undefined;

	const Sampled = Parts[3] === "01";

	return {
		ParentSpanID: Parts[2]!,

		Sampled,

		TraceID: Parts[1]!,
	};
};
