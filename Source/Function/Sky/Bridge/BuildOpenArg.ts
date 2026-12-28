/**
 * # Element/Sky/Source/Function/Sky/Bridge/BuildOpenArg.ts: normalises URI-shaped input into a `URI` instance the workbench can consume.
 *
 * ## Contract
 *
 * - `BuildOpenArg(<GetServices>, <Source>) -> <Result>`: returns a real URI built with `__CEL_SERVICES__.URI.from(...)` when that handle exists, a `URIComponents` POJO with `$mid: 1` otherwise, and `<Source>` unchanged when no parts can be extracted.
 * - Accepts a string (a URL with `://` is parsed with `URL`; any other non-empty string becomes a `file` path), a URI-like object (`scheme`, `path`/`fsPath`, `authority`, `query`, `fragment`), or a workspace-folder wrapper (`{ uri: ... }`).
 * - MUST prefer `URI.from` over the POJO so in-process consumers can call `.with()` / `.toString()`.
 *
 * ## Limits
 *
 * - A `URI.from` throw falls through to the POJO; the POJO keeps `$mid: 1` so `URI.revive` can lift it.
 * - Returns `<Source>` unchanged for `null`, `undefined`, a non-object non-string, an empty string, an unparseable URL, or an object with no path.
 *
 * Because: `vscode.env.openExternal(uri)` requires a real `URI`; a plain POJO surfaces as `is not a function` deep inside `_openExternal`.
 */

import { NormalizeURIComponents } from "@codeeditorland/common/Target/Function/NormalizeURIKey.js";

// Minimal structural shape - the helper only needs `URI?.from(parts)`,
// not the full `CelServices` surface. Keeping the type local avoids a
// circular `import type` from Bridge.ts which still evaluates at
// compile-time and would couple this module's emit ordering.
/** Minimal structural shape - the helper only needs `URI?.from(parts)`. */
interface ServicesProbe {

	URI?: {
		from(parts: {
			scheme: string;

			authority?: string;

			path?: string;

			query?: string;

			fragment?: string;
		}): unknown;
	};
}

/** Build a workbench URI from `<Source>` via `GetServices().URI`, or a `$mid: 1` POJO fallback. */
export default (
	GetServices: () => ServicesProbe | null,

	Source: unknown,
): unknown => {

	const Constructor = GetServices()?.URI;

	const ExtractParts = (
		Value: unknown,
	): {
		Scheme: string;

		Authority: string;

		Path: string;

		Query: string;

		Fragment: string;
	} | null => {
		if (Value == null) return null;

		if (typeof Value === "string") {
			const Trimmed = Value.trim();

			if (!Trimmed) return null;

			if (Trimmed.includes("://")) {
				try {
					// Shared URI converter: keeps the URL parse, percent decode
					// and query/fragment split in one owner. Strict mode preserves
					// this helper's contract of returning the source unchanged for
					// an unparseable URL or a malformed percent escape.
					const Parts = NormalizeURIComponents(Trimmed, true);

					return {
						Authority: Parts.authority,

						Fragment: Parts.fragment,

						Path: Parts.path,

						Query: Parts.query,

						Scheme: Parts.scheme,
					};
				} catch {
					return null;
				}
			}

			return {
				Authority: "",

				Fragment: "",

				Path: Trimmed,

				Query: "",

				Scheme: "file",
			};
		}

		if (typeof Value !== "object") return null;

		const Holder = Value as Record<string, unknown>;

		if (Holder["uri"] && typeof Holder["uri"] === "object") {
			return ExtractParts(Holder["uri"]);
		}

		const Scheme = String(Holder["scheme"] ?? "file");

		const Path = String(Holder["path"] ?? Holder["fsPath"] ?? "");

		if (!Path) return null;

		return {
			Authority: String(Holder["authority"] ?? ""),

			Fragment: String(Holder["fragment"] ?? ""),

			Path,

			Query: String(Holder["query"] ?? ""),

			Scheme,
		};
	};

	const Parts = ExtractParts(Source);

	if (!Parts) return Source;

	if (Constructor) {
		try {
			return Constructor.from({
				authority: Parts.Authority,
				fragment: Parts.Fragment,
				path: Parts.Path,
				query: Parts.Query,
				scheme: Parts.Scheme,
			});
		} catch {
			/* swallow-policy: justified expected URI.from fallback to POJO */
		}
	}

	return {
		$mid: 1,

		authority: Parts.Authority,

		fragment: Parts.Fragment,

		path: Parts.Path,

		query: Parts.Query,

		scheme: Parts.Scheme,
	};
};
