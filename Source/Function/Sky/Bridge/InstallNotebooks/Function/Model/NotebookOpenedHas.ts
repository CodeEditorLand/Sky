/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/Model/NotebookOpenedHas.ts: checks whether `sky://notebook/opened` announced the notebook for one URI
 *
 * @module Bridge/InstallNotebooks/Function/Model/NotebookOpenedHas
 */

import NotebooksBridgeState from "../../Value/NotebooksBridgeState.js";

import URIText from "../URI/URIText.js";

/**
 * Whether `sky://notebook/opened` announced the notebook for `URI`. The opened
 * payload carries URI components (whose `URIText` is the path) while a
 * workbench model URI stringifies to the full `scheme:path`, so both forms are
 * matched by suffix, the same way `ResolveNotebookContext` pairs editors.
 */
const NotebookOpenedHas = (URI: unknown): boolean => {
	const Target = URIText(URI);

	if (!Target) return false;

	if (NotebooksBridgeState.OpenedNotebooks.has(Target)) return true;

	for (const Known of NotebooksBridgeState.OpenedNotebooks.keys()) {
		if (!Known) continue;

		if (
			Target === Known ||
			Target.endsWith(Known) ||
			Known.endsWith(Target)
		) {
			return true;
		}
	}

	return false;
};

export default NotebookOpenedHas;

