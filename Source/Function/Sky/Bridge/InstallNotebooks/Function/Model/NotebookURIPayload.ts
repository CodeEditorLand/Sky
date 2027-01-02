/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/Model/NotebookURIPayload.ts: builds JSON-safe URI components accepted by the workbench `NormalizeURI` shape
 *
 * @module Bridge/InstallNotebooks/Function/Model/NotebookURIPayload
 */

import URIText from "../URI/URIText.js";

/** JSON-safe URI components (`NormalizeURI` accepts this shape). */
const NotebookURIPayload = (URI: unknown): unknown => {
	const Value = URI as any;

	if (
		Value &&
		typeof Value === "object" &&
		typeof Value.scheme === "string" &&
		typeof Value.path === "string"
	) {
		return {
			authority:
				typeof Value.authority === "string" ? Value.authority : "",

			fragment: typeof Value.fragment === "string" ? Value.fragment : "",

			path: Value.path,

			query: typeof Value.query === "string" ? Value.query : "",

			scheme: Value.scheme,
		};
	}

	return URIText(URI);
};

export default NotebookURIPayload;

