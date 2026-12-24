/**
 * # Sky/Source/Workbench/Electron/Traceparent/Bridge/Function/ConsumeFromPayload.ts: strips `_traceparent` and registers the decoded context.
 *
 * @module Traceparent/Bridge/Function/ConsumeFromPayload
 */

import CurrentContext from "../State/CurrentContext.js";

import Parse from "./Parse.js";

/**
 * Strip `_traceparent` from a Tauri event payload and register the decoded
 * context. Returns a shallow copy in dev; outside dev, or for a non-object
 * payload, returns `Payload` unchanged. A missing or unparsable header leaves
 * `CurrentContext` as it was.
 */
export default (<Payload extends Record<string, unknown>>(
	Payload: Payload | undefined,
): Payload | undefined => {
	if (!import.meta.env.DEV) return Payload;

	if (!Payload || typeof Payload !== "object") return Payload;

	const Header = (Payload as Record<string, unknown>)["_traceparent"];

	if (typeof Header === "string" && Header.length > 0) {
		const Decoded = Parse(Header);

		if (Decoded) {
			CurrentContext.Current = Decoded;
		}
	}

	const Cleaned = { ...Payload } as Record<string, unknown>;

	delete Cleaned["_traceparent"];

	return Cleaned as Payload;
});
