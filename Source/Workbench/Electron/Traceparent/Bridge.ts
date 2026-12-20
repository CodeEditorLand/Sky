/**
 * # Sky/Source/Workbench/Electron/Traceparent/Bridge.ts: W3C traceparent parsing and child-span linking for Tauri event payloads.
 *
 * @module TraceparentBridge
 *
 * ## Contract
 *
 * - `Parse(Header) -> TraceContext | undefined`: accepts only four `-`-separated parts with version `"00"`, a 32-hex-character trace ID and a 16-hex-character span ID; `Sampled` is `Flags === "01"`.
 * - `ConsumeFromPayload(Payload) -> Payload | undefined`: in dev, returns a shallow copy with `_traceparent` removed and registers the parsed context when the header parses; outside dev returns `Payload` unchanged.
 * - `Current() -> TraceContext | undefined` reads and `Clear() -> void` resets the registered context; both no-op outside dev.
 * - `Build() -> string`: returns `<version>-<trace>-<span>-01`, reusing `CurrentContext.TraceID` or a random 16-byte trace ID, with a fresh random 8-byte span ID; returns `""` outside dev.
 * - Default export is `{ Build, Clear, ConsumeFromPayload, Current, Parse }`.
 * - `MUST` keep the field names `TraceID`, `ParentSpanID`, `Sampled` in step with `Common/Configuration/Source/Telemetry/Traceparent` (Rust), which the header round-trips through.
 *
 * ## Limits
 *
 * - `Parse` is not gated on `import.meta.env.DEV`; only `ConsumeFromPayload`, `Current`, `Clear` and `Build` are.
 * - Does not clear the registered context automatically: `ConsumeFromPayload` overwrites it and `Clear` is the only reset.
 * - `ConsumeFromPayload` returns a copy even when no `_traceparent` key is present, so object identity is not preserved in dev.
 * - `Build` always emits flags `01`, regardless of the parent's `Sampled` value.
 * - No module in `Sky/Source` imports this bridge; it is not wired into any event handler.
 */

/** Decoded W3C traceparent fields; `TraceID` and `ParentSpanID` are lowercase hex. */
export type TraceContext = {

	/** 32-hex-character trace ID shared with the parent span. */
	readonly TraceID: string;

	/** 16-hex-character ID of the parent span. */
	readonly ParentSpanID: string;

	/** True only when the trace flags were exactly `"01"`. */
	readonly Sampled: boolean;
};

/** Context registered by the most recent successful `ConsumeFromPayload`. */
let CurrentContext: TraceContext | undefined;

/** The only accepted traceparent version, `"00"`. */
const VERSION = "00";

/** Parse a traceparent header; returns `undefined` for any shape other than `00-<32 hex>-<16 hex>-<flags>`. */
export const Parse = (Header: string): TraceContext | undefined => {

	const Parts = Header.split("-");

	if (Parts.length !== 4) return undefined;

	if (Parts[0] !== VERSION) return undefined;

	if (!/^[0-9a-f]{32}$/.test(Parts[1]!)) return undefined;

	if (!/^[0-9a-f]{16}$/.test(Parts[2]!)) return undefined;

	const Sampled = Parts[3] === "01";

	return {
		ParentSpanID: Parts[2]!,

		Sampled,

		TraceID: Parts[1]!,
	};
};

/**
 * Strip `_traceparent` from a Tauri event payload and register the decoded
 * context. Returns a shallow copy in dev; outside dev, or for a non-object
 * payload, returns `Payload` unchanged. A missing or unparsable header leaves
 * `CurrentContext` as it was.
 */
export const ConsumeFromPayload = <Payload extends Record<string, unknown>>(
	Payload: Payload | undefined,
): Payload | undefined => {

	if (!import.meta.env.DEV) return Payload;

	if (!Payload || typeof Payload !== "object") return Payload;

	const Header = (Payload as Record<string, unknown>)["_traceparent"];

	if (typeof Header === "string" && Header.length > 0) {
		const Decoded = Parse(Header);

		if (Decoded) {
			CurrentContext = Decoded;
		}
	}

	const Cleaned = { ...Payload } as Record<string, unknown>;

	delete Cleaned["_traceparent"];

	return Cleaned as Payload;
};

/**
 * Read the context registered by the most recent `ConsumeFromPayload`; returns
 * `undefined` outside dev or when nothing has been registered.
 */
export const Current = (): TraceContext | undefined => {

	if (!import.meta.env.DEV) return undefined;

	return CurrentContext;
};

/**
 * Clear the registered context so a later untraced event does not inherit the
 * previous handler's trace ID. No-op outside dev.
 */
export const Clear = (): void => {

	if (!import.meta.env.DEV) return;

	CurrentContext = undefined;
};

/** Generate `Bytes` random bytes as lowercase hex. */
const RandomHex = (Bytes: number): string => {

	const Buffer = new Uint8Array(Bytes);

	crypto.getRandomValues(Buffer);

	return Array.from(Buffer, (B) => B.toString(16).padStart(2, "0")).join("");
};

/**
 * Build an outgoing traceparent header for Sky → Mountain calls, reusing
 * `CurrentContext.TraceID` when present and otherwise a random trace ID.
 * Returns `""` outside dev.
 */
export const Build = (): string => {

	if (!import.meta.env.DEV) return "";

	const TraceID = CurrentContext?.TraceID ?? RandomHex(16);

	const SpanID = RandomHex(8);

	return `${VERSION}-${TraceID}-${SpanID}-01`;
};

/** Default export: the bridge's five functions in one object. */
export default { Build, Clear, ConsumeFromPayload, Current, Parse };
