/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Function/Normalize/NormalizeColor.ts: converts the extension-host color array or object to Monaco's shape.
 *
 * @module Bridge/InstallLanguageFeatures/Function/Normalize/NormalizeColor
 */

/** Convert the extension-host color array or object to Monaco's shape. */
export default (
	Color: any,
): { alpha: number; blue: number; green: number; red: number } => {
	if (Array.isArray(Color)) {
		return {
			alpha: Number(Color[3] ?? 1),

			blue: Number(Color[2] ?? 0),

			green: Number(Color[1] ?? 0),

			red: Number(Color[0] ?? 0),
		};
	}

	if (Color !== null && typeof Color === "object") {
		return {
			alpha: Number(Color.alpha ?? 1),

			blue: Number(Color.blue ?? 0),

			green: Number(Color.green ?? 0),

			red: Number(Color.red ?? 0),
		};
	}

	return { alpha: 1, blue: 0, green: 0, red: 0 };
};
