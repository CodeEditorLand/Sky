/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Function/Normalize/ModelURI.ts: reads a model's URI string or an empty string.
 *
 * @module Bridge/InstallLanguageFeatures/Function/Normalize/ModelURI
 */

/** The model's URI string, or `""` when absent. */
export default (Model: any): string => {
	const URI = Model?.uri;

	if (!URI) return "";

	try {
		if (typeof URI.toString === "function") return URI.toString();
	} catch {
		/* fall through to String */
	}

	return String(URI);
};
