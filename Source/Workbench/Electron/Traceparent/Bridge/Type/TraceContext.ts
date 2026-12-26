/**
 * # Sky/Source/Workbench/Electron/Traceparent/Bridge/Type/TraceContext.ts: decoded W3C traceparent fields.
 *
 * @module Traceparent/Bridge/Type/TraceContext
 */

/** Decoded W3C traceparent fields; `TraceID` and `ParentSpanID` are lowercase hex. */
type TraceContext = {

	/** 32-hex-character trace ID shared with the parent span. */
	readonly TraceID: string;

	/** 16-hex-character ID of the parent span. */
	readonly ParentSpanID: string;

	/** True only when the trace flags were exactly `"01"`. */
	readonly Sampled: boolean;
};

export type { TraceContext as default };
