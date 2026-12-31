/**
 * # Sky/Source/Function/Sky/Bridge/URI.ts: one URI adapter over the workbench's upstream URI class.
 *
 * @module Bridge/URI
 *
 * ## Contract
 *
 * - `ResolveURI` prefers `Services.URI`, then `globalThis.__CEL_SERVICES__.URI`.
 *   It deliberately does not statically import the compiled upstream
 *   `vs/base/common/uri.js`: Sky's non-bundled Vite build externalizes
 *   `@codeeditorland/rest/` specifiers, so such an import would remain a bare
 *   browser specifier and fail module evaluation for every bridge chunk that
 *   imports this adapter (`InstallTasksAndDecorations`, `InstallComments`,
 *   `InstallDebug`, `InstallEditorOperations`, `InstallUIRequests`).
 * - `ReadURIText` reads a string, `external`, `value`, or `scheme`/`authority`/`path`
 *   record into its URI text form.
 * - `ReviveURI` returns a URI instance or `undefined`; `ReviveURIOrValue`
 *   returns the original value when no URI can be revived; `ExtractURIComponents`
 *   returns the plain component record the ext host revives.
 *
 * ## Limits
 *
 * - All adapters swallow URI parse/revive failures and return their documented
 *   fallback instead of throwing when the exposed constructor is absent.
 */

import { CelServiceKey, ReadCelService } from "./Services.Registry.js";
import { CelServiceKey, ReadCelServiceValue } from "../../../../../../Services.Registry.js";

/** Resolve the upstream URI constructor from the exposed workbench services. */
const ResolveURI = (Services?: any): any =>
	ReadCelServiceValue<any>(CelServiceKey.URI, Services) ?? undefined;

/** Read a URI-shaped value into its string form. */
export const ReadURIText = (Value: any): string => {
	if (typeof Value === "string") return Value;

	if (Value && typeof Value === "object") {
		if (typeof Value.external === "string") return Value.external;

		if (typeof Value.value === "string") return Value.value;

		if (typeof Value.path === "string") {
			if (typeof Value.scheme === "string") {
				return `${Value.scheme}://${Value.authority ?? ""}${Value.path}`;
			}

			return Value.path;
		}
	}

	return "";
};

/** Revive a URI string or component record, or return `undefined`. */
export const ReviveURI = (Value: any, Services?: any): any => {
	const URI = ResolveURI(Services);

	try {
		if (Value && typeof Value === "object") {
			const Candidate = Value;

			if (
				typeof Candidate.with === "function" &&
				typeof Candidate.toString === "function"
			) {
				return Candidate;
			}

			if (typeof Candidate.scheme === "string") {
				if (typeof URI?.revive === "function") {
					const Revived = URI.revive(Candidate);

					if (Revived) return Revived;
				}

				if (typeof URI?.from === "function") return URI.from(Candidate);
			}

			const Text = ReadURIText(Candidate);

			if (Text && typeof URI?.parse === "function")
				return URI.parse(Text);
		}

		if (
			typeof Value === "string" &&
			Value.length > 0 &&
			typeof URI?.parse === "function"
		) {
			return URI.parse(Value);
		}
	} catch {
		/* swallow-policy: justified expected URI parse fallback */
	}

	return undefined;
};

/** Revive a URI string or component record, returning the input on failure. */
export const ReviveURIOrValue = (Value: any, Services?: any): any => {
	if (!Value) return undefined;

	const URI = ResolveURI(Services);

	try {
		if (typeof Value === "string") {
			return typeof URI?.parse === "function" ? URI.parse(Value) : Value;
		}

		if (typeof Value === "object") {
			if (typeof URI?.revive === "function") return URI.revive(Value);

			if (typeof URI?.from === "function") return URI.from(Value);
		}
	} catch {
		/* swallow-policy: justified expected URI parse fallback */
	}

	return Value;
};

/** Serialize a URI-like value into URI components the ext host can `URI.revive`. */
export const ExtractURIComponents = (Value: any, Services?: any): any => {
	const URI = ResolveURI(Services);

	try {
		if (!Value) return undefined;

		if (typeof Value.toJSON === "function") {
			const JSON = Value.toJSON();

			if (JSON && typeof JSON === "object" && JSON !== Value) {
				return ExtractURIComponents(JSON, Services);
			}
		}

		if (
			typeof Value.scheme === "string" &&
			typeof Value.path === "string"
		) {
			return {
				authority: Value.authority ?? "",

				fragment: Value.fragment ?? "",

				path: Value.path,

				query: Value.query ?? "",

				scheme: Value.scheme,
			};
		}

		if (
			typeof Value === "string" &&
			Value.length > 0 &&
			typeof URI?.parse === "function"
		) {
			return ExtractURIComponents(URI.parse(Value), Services);
		}
	} catch {
		/* swallow-policy: justified expected URI parse fallback */
	}

	return undefined;
};
