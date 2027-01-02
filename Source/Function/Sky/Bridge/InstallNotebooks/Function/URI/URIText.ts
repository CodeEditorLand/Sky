/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/URI/URIText.ts: reads a URI string, component record or `URI` value into its text form
 *
 * @module Bridge/InstallNotebooks/Function/URI/URIText
 */

/** Reads a URI string/component/`URI` value into its text form. */
const URIText = (URI: unknown): string => {
	if (typeof URI === "string") return URI;

	if (!URI || typeof URI !== "object") return "";

	const Value = URI as any;

	try {
		if (
			typeof Value.toString === "function" &&
			Value.toString !== Object.prototype.toString
		) {
			return String(Value.toString());
		}
	} catch {
		/* fall through to the component fields */
	}

	return String(Value.path ?? Value.fsPath ?? Value.external ?? "");
};

export default URIText;

