/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/Edit/CanonicalizeResourceKey.ts: builds the canonical comparison key for an edit resource.
 *
 * @module Bridge/InstallEditorAndOutput/Function/Edit/CanonicalizeResourceKey
 */

import HydrateEditURI from "./HydrateEditURI.js";

/** Canonical comparison key: decoded path, lowercased scheme/authority, Windows drive-letter case folded. */
export default (URI: any, Resource: any): string | null => {
	if (!Resource) return null;

	let Candidate = Resource;

	if (typeof Candidate === "string") {
		const Hydrated = HydrateEditURI(URI, Candidate);

		if (Hydrated) {
			Candidate = Hydrated;
		} else {
			const Match =
				/^([a-zA-Z][a-zA-Z0-9+.-]*):(?:\/\/([^/?#]*))?([^?#]*)(?:\?([^#]*))?(?:#(.*))?$/.exec(
					Candidate,
				);

			if (!Match) return null;

			let DecodedPath = Match[3] ?? "";

			try {
				DecodedPath = decodeURIComponent(DecodedPath);
			} catch {
				/* keep the raw path */
			}

			Candidate = {
				authority: Match[2] ?? "",

				fragment: Match[5] ?? "",

				path: DecodedPath,

				query: Match[4] ?? "",

				scheme: Match[1],
			};
		}
	}

	if (!Candidate || typeof Candidate !== "object") return null;

	let Scheme = String(
		Candidate.scheme ?? Candidate._scheme ?? "file",
	);

	let Authority = String(
		Candidate.authority ?? Candidate._authority ?? "",
	);

	let Path = String(Candidate.path ?? Candidate._path ?? "");

	const Query = String(Candidate.query ?? Candidate._query ?? "");

	const Fragment = String(
		Candidate.fragment ?? Candidate._fragment ?? "",
	);

	if (
		!Path &&
		typeof Candidate.fsPath === "string" &&
		Candidate.fsPath
	) {
		Path = Candidate.fsPath.replace(/\\/g, "/");

		if (!Path.startsWith("/")) Path = `/${Path}`;
	}

	Scheme = Scheme.toLowerCase();

	if (Scheme === "file") {
		Authority = Authority.toLowerCase();

		Path = Path.replace(/\\/g, "/");

		if (/^\/[a-zA-Z]%3[aA](\/|$)/.test(Path)) {
			Path = Path.replace(/^(\/[a-zA-Z])%3[aA]/, "$1:");
		}

		if (/^\/[a-zA-Z]:(\/|$)/.test(Path)) Path = Path.toLowerCase();
	}

	return `${Scheme}://${Authority}${Path}?${Query}#${Fragment}`;
};
