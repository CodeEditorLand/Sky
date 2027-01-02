/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/URI/ReviveURI.ts: revives a URI payload through the workbench `URI` class when exposed
 *
 * @module Bridge/InstallNotebooks/Function/URI/ReviveURI
 */

import ReadServices from "../Bridge/ReadServices.js";

import URIText from "./URIText.js";

/** Revives a URI payload through the workbench `URI` class when exposed. */
const ReviveURI = (URI: unknown): unknown => {
	const URIService = ReadServices()?.URI;

	if (!URIService) return URI;

	try {
		if (typeof URIService.revive === "function")
			return URIService.revive(URI);

		if (typeof URIService.parse === "function") {
			const Text = URIText(URI);

			return Text ? URIService.parse(Text) : URI;
		}
	} catch {
		/* fall through to the raw payload */
	}

	return URI;
};

export default ReviveURI;

