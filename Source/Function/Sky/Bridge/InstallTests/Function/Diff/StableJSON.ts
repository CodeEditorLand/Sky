/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Diff/StableJSON.ts: normalizes a JSON value into deterministic key order for diff batch dedupe
 *
 * @module Bridge/InstallTests/Function/Diff/StableJSON
 */

/** Deterministic JSON key order for diff batch dedupe across Rust/JS paths. */
const StableJSON = (Value: any): any => {
	if (Array.isArray(Value)) return Value.map(StableJSON);

	if (Value && typeof Value === "object") {
		const Out: any = {};

		for (const Key of Object.keys(Value).sort()) {
			Out[Key] = StableJSON(Value[Key]);
		}

		return Out;
	}

	return Value;
};

export default StableJSON;
