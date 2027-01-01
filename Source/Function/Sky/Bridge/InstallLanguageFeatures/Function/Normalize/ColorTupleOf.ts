/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Function/Normalize/ColorTupleOf.ts: converts a Monaco color object or array to the ext-host RGBA tuple.
 *
 * @module Bridge/InstallLanguageFeatures/Function/Normalize/ColorTupleOf
 */

import NormalizeColor from "./NormalizeColor.js";

/** Convert a Monaco color object or array to the ext-host RGBA tuple. */
export default (Color: any): number[] => {
	const Normalized = NormalizeColor(Color);

	return [
		Normalized.red,

		Normalized.green,

		Normalized.blue,

		Normalized.alpha,
	];
};
