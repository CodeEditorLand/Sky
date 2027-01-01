/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Function/Transfer/DropOrPasteEditsOf.ts: normalizes ext-host drop/paste edit DTOs for the workbench.
 *
 * @module Bridge/InstallLanguageFeatures/Function/Transfer/DropOrPasteEditsOf
 */

import ArrayOf from "../Normalize/ArrayOf.js";

import KindOf from "../Normalize/KindOf.js";

import ReviveUris from "../Normalize/ReviveUris.js";

import type LanguageFeatureRuntime from "../../Type/LanguageFeatureRuntime.js";

/** Normalize ext-host drop/paste edit DTOs for the workbench. */
export default (
	Runtime: LanguageFeatureRuntime,

	Response: any,

	DefaultKind: boolean,
): any[] =>
	ArrayOf(Response).map((Edit: any) => {
		const Kind =
			Edit?.kind === undefined || Edit?.kind === null
				? DefaultKind
					? KindOf("")
					: undefined
				: KindOf(Edit.kind);

		const YieldTo = Array.isArray(Edit?.yieldTo)
			? Edit.yieldTo.map((Each: any) => ({
					kind: KindOf(Each),
				}))
			: undefined;

		const AdditionalEdit =
			Edit?.additionalEdit !== undefined &&
			Edit?.additionalEdit !== null
				? ReviveUris(Runtime, Edit.additionalEdit)
				: undefined;

		return {
			...Edit,

			additionalEdit: AdditionalEdit,

			kind: Kind,

			yieldTo: YieldTo,
		};
	});
