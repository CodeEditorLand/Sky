/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/ApplyTextEdits/CanonicalResourceKey.ts: computes the decoded, drive-case-folded key used to match the open model URI.
 *
 * @module Bridge/InstallEditorOperations/Function/ApplyTextEdits/CanonicalResourceKey
 */

import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";

import ReadResourceText from "./ReadResourceText.js";

/** Decoded, drive-case-folded key used to match the open model URI. */
export default (Services: any, Raw: any): string => {
	const Text = ReadResourceText(Raw);

	if (!Text) return "";

	let Scheme = "file";

	let Authority = "";

	let Path = "";

	let Query = "";

	let Fragment = "";

	try {
		const Parsed =
			typeof ReadCelService<any>(CelServiceKey.URI, Services)
				?.parse === "function"
				? Services.URI.parse(Text)
				: null;

		if (Parsed) {
			Scheme = String(Parsed.scheme ?? "file");

			Authority = String(Parsed.authority ?? "");

			Path = String(Parsed.path ?? "");

			Query = String(Parsed.query ?? "");

			Fragment = String(Parsed.fragment ?? "");
		}
	} catch {
		/* fall back to the regex below */
	}

	if (!Path) {
		const Match =
			/^([a-zA-Z][a-zA-Z0-9+.-]*):(?:\/\/([^/?#]*))?([^?#]*)(?:\?([^#]*))?(?:#(.*))?$/.exec(
				Text,
			);

		if (Match) {
			Scheme = Match[1] ?? "file";

			Authority = Match[2] ?? "";

			Path = Match[3] ?? "";

			Query = Match[4] ?? "";

			Fragment = Match[5] ?? "";

			try {
				Path = decodeURIComponent(Path);
			} catch {
				/* keep raw */
			}
		}
	}

	Scheme = Scheme.toLowerCase();

	if (Scheme === "file") {
		Authority = Authority.toLowerCase();

		Path = Path.replace(/\\/g, "/");

		if (/^\/[a-zA-Z]%3[aA](\/|$)/.test(Path))
			Path = Path.replace(/^(\/[a-zA-Z])%3[aA]/, "$1:");

		if (/^\/[a-zA-Z]:(\/|$)/.test(Path)) Path = Path.toLowerCase();
	}

	return `${Scheme}://${Authority}${Path}?${Query}#${Fragment}`;
};
