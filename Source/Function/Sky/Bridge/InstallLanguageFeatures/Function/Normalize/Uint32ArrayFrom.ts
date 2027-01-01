/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Function/Normalize/Uint32ArrayFrom.ts: converts a numeric array or typed array into `Uint32Array`.
 *
 * @module Bridge/InstallLanguageFeatures/Function/Normalize/Uint32ArrayFrom
 */

/** Convert a numeric array or typed array into `Uint32Array`. */
export default (Data: any): Uint32Array => {
	if (Data instanceof Uint32Array) return Data;

	if (Array.isArray(Data)) {
		return Uint32Array.from(Data, (Value: any) => Number(Value) >>> 0);
	}

	if (
		Data !== null &&
		typeof Data === "object" &&
		typeof Data.length === "number"
	) {
		return Uint32Array.from(
			Data as ArrayLike<number>,

			(Value: any) => Number(Value) >>> 0,
		);
	}

	return new Uint32Array(0);
};
