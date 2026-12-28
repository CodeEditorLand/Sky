/**
 * # Sky/Source/Shell/RouteShell/Selection/Canonical.ts: resolves a variant name or alias.
 *
 * @module Shell/RouteShell/Selection/Canonical
 */

import type Variant from "../Type/Variant.js";

import Variants from "../Value/Variants.js";

const Aliases: Readonly<Record<string, Variant>> = {

	browser: "Browser",

	browserproxy: "BrowserProxy",

	bundled: "Bundled/Workbench",

	"bundled/browser": "Bundled/Browser",

	"bundled/electron": "Bundled/Electron",

	"bundled/sessions": "Bundled/Sessions",

	"bundled/workbench": "Bundled/Workbench",

	electron: "Electron",

	mountain: "Mountain",

	"mountain/webviewhost": "Mountain/WebviewHost",

	node: "Node",
};

/** Resolve a variant name (case-insensitive, aliases included) or throw naming the known variants. */
export default (Value: string): Variant => {

	const Match = Aliases[Value.trim().toLowerCase()];

	if (Match !== undefined) return Match;

	throw new Error(
		`Unknown Variant "${Value}". Known: ${Variants.join(", ")}`,
	);
};
