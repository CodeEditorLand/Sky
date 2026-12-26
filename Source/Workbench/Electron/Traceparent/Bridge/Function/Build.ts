/**
 * # Sky/Source/Workbench/Electron/Traceparent/Bridge/Function/Build.ts: builds an outgoing traceparent header.
 *
 * @module Traceparent/Bridge/Function/Build
 */

import CurrentContext from "../State/CurrentContext.js";

import Version from "../Value/Version.js";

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
export default (): string => {

	if (!import.meta.env.DEV) return "";

	return `${Version}-${CurrentContext.Current?.TraceID ?? RandomHex(16)}-${RandomHex(8)}-01`;
};
