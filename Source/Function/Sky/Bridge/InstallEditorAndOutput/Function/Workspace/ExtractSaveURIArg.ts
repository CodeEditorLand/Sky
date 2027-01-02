/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/Workspace/ExtractSaveURIArg.ts: extracts the requested URI from a save/saveAs payload across wire shapes.
 *
 * @module Bridge/InstallEditorAndOutput/Function/Workspace/ExtractSaveURIArg
 */

// Extracts the requested URI from a save/saveAs payload. Mountain's
// `$save(uriComponents, { saveAs })` relay sends a URIComponents object,
// notebook saves send `{ uri, bytes }`, and older emitters send a bare
// string, `{ external }` or a URI instance with a custom `toString`.
// `[object Object]` is never a URI.
const ExtractSaveURIArg = (Payload: any): any => {
	if (Payload === null || Payload === undefined) return null;

	if (typeof Payload === "string") return Payload;

	if (Array.isArray(Payload)) {
		return Payload.length > 0 ? ExtractSaveURIArg(Payload[0]) : null;
	}

	if (typeof Payload !== "object") return null;

	if (Payload.uri !== undefined) return Payload.uri;

	if (Payload.external !== undefined) return Payload.external;

	if (typeof Payload.href === "string") return Payload.href;

	if (
		typeof Payload.scheme === "string" &&
		typeof Payload.path === "string"
	) {
		return Payload;
	}

	if (
		typeof Payload.toString === "function" &&
		Payload.toString !== Object.prototype.toString
	) {
		return Payload.toString();
	}

	return null;
};

export default ExtractSaveURIArg;
