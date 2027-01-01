/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Function/Normalize/ReviveUris.ts: revives `$mid` URI components anywhere in a result tree.
 *
 * @module Bridge/InstallLanguageFeatures/Function/Normalize/ReviveUris
 */

import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";

import type LanguageFeatureRuntime from "../../Type/LanguageFeatureRuntime.js";

/** Revive `$mid` URI components anywhere in a result tree. */
export default (Runtime: LanguageFeatureRuntime, Value: any): any => {
	const URI = ReadCelService<any>(CelServiceKey.URI, Runtime.GetServices());

	const ReviveOne = (Candidate: any): any => {
		try {
			if (typeof URI?.revive === "function")
				return URI.revive(Candidate);

			if (typeof URI?.from === "function") return URI.from(Candidate);

			if (
				typeof URI?.parse === "function" &&
				typeof Candidate?.external === "string"
			) {
				return URI.parse(Candidate.external);
			}
		} catch {
			/* keep the raw value when revival fails */
		}

		return Candidate;
	};

	const LooksLikeURI = (Candidate: any): boolean =>
		Candidate !== null &&
		typeof Candidate === "object" &&
		!Array.isArray(Candidate) &&
		(Candidate.$mid === 1 ||
			(typeof Candidate.scheme === "string" &&
				typeof Candidate.path === "string"));

	const URIKeys = new Set([
		"documentUri",

		"modifiedUri",

		"originalUri",

		"resource",

		"target",

		"targetUri",

		"uri",
	]);

	const Walk = (Input: any, Field?: string): any => {
		if (Array.isArray(Input)) return Input.map((Each) => Walk(Each));

		if (
			typeof Input === "string" &&
			Field !== undefined &&
			URIKeys.has(Field) &&
			typeof URI?.parse === "function"
		) {
			try {
				return URI.parse(Input);
			} catch {
				return Input;
			}
		}

		if (Input !== null && typeof Input === "object") {
			if (LooksLikeURI(Input)) return ReviveOne(Input);

			const Output: Record<string, unknown> = {};

			for (const Key of Object.keys(Input)) {
				Output[Key] = Walk(Input[Key], Key);
			}

			return Output;
		}

		return Input;
	};

	return Walk(Value);
};
