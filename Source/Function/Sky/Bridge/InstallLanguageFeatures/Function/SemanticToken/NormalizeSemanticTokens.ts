/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Function/SemanticToken/NormalizeSemanticTokens.ts: normalizes full/delta semantic-token replies into Monaco results.
 *
 * @module Bridge/InstallLanguageFeatures/Function/SemanticToken/NormalizeSemanticTokens
 */

import Uint32ArrayFrom from "../Normalize/Uint32ArrayFrom.js";

import SemanticTokenLegend from "../../Value/SemanticTokenLegend.js";

/** Normalize full/delta semantic-token replies into Monaco results. */
export default (Response: any): any => {
	if (!Response) return null;

	const ResponseLegend = Response._legend;

	if (
		ResponseLegend &&
		typeof ResponseLegend === "object" &&
		Array.isArray(ResponseLegend.tokenTypes) &&
		Array.isArray(ResponseLegend.tokenModifiers)
	) {
		SemanticTokenLegend.tokenTypes =
			ResponseLegend.tokenTypes.map(String);

		SemanticTokenLegend.tokenModifiers =
			ResponseLegend.tokenModifiers.map(String);
	}

	if (Response.type === "delta" && Array.isArray(Response.deltas)) {
		return {
			edits: Response.deltas.map((Delta: any) => ({
				data: Delta.data ? Uint32ArrayFrom(Delta.data) : undefined,

				deleteCount: Number(Delta.deleteCount ?? 0),

				start: Number(Delta.start ?? 0),
			})),

			resultId:
				Response.id !== undefined
					? String(Response.id)
					: Response.resultId,
		};
	}

	const Data = Response.data ?? Response.resultData;

	if (Data === undefined) return null;

	return {
		data: Uint32ArrayFrom(Data),

		resultId:
			Response.id !== undefined
				? String(Response.id)
				: Response.resultId,
	};
};
