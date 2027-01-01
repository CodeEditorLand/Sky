/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Function/Normalize/MergeDefined.ts: copies defined fields from `Source` onto `Target`.
 *
 * @module Bridge/InstallLanguageFeatures/Function/Normalize/MergeDefined
 */

/** Copies defined fields from `Source` onto `Target` (VS Code `mixin`). */
export default (Target: any, Source: any): any => {
	const Output = { ...Target };

	if (Source !== null && typeof Source === "object") {
		for (const Key of Object.keys(Source)) {
			if (Source[Key] !== undefined) Output[Key] = Source[Key];
		}
	}

	return Output;
};
