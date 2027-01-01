/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Function/Normalize/OptionsOf.ts: copies the formatting options the extension host understands.
 *
 * @module Bridge/InstallLanguageFeatures/Function/Normalize/OptionsOf
 */

/** Copy the formatting options the extension host understands. */
export default (Options: any): Record<string, unknown> => {
	const Result: Record<string, unknown> = {
		insertSpaces:
			typeof Options?.insertSpaces === "boolean"
				? Options.insertSpaces
				: true,

		tabSize: typeof Options?.tabSize === "number" ? Options.tabSize : 4,
	};

	for (const Key of [
		"insertFinalNewline",

		"trimFinalNewlines",

		"trimTrailingWhitespace",
	]) {
		if (typeof Options?.[Key] === "boolean") Result[Key] = Options[Key];
	}

	return Result;
};
