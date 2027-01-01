/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Function/Transfer/URIKeyOf.ts: builds a stable key for a workbench URI in the multi-document highlight map.
 *
 * @module Bridge/InstallLanguageFeatures/Function/Transfer/URIKeyOf
 */

/** Stable key for a workbench URI in the multi-document highlight map. */
export default (URI: any): string => {
	if (URI === null || URI === undefined) return "";

	try {
		if (
			typeof URI.toString === "function" &&
			URI.toString !== Object.prototype.toString
		) {
			return URI.toString();
		}
	} catch {
		/* fall through to component serialization */
	}

	if (typeof URI.external === "string") return URI.external;

	if (typeof URI.scheme === "string" && typeof URI.path === "string") {
		const Authority =
			typeof URI.authority === "string" ? URI.authority : "";

		let Text = `${URI.scheme}://${Authority}${URI.path}`;

		if (typeof URI.query === "string" && URI.query.length > 0) {
			Text += `?${URI.query}`;
		}

		if (typeof URI.fragment === "string" && URI.fragment.length > 0) {
			Text += `#${URI.fragment}`;
		}

		return Text;
	}

	return String(URI);
};
