/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Function/ResolveLandDisabled.ts: decides whether Land customisations are disabled from import.meta.env or localStorage.
 *
 * @module Bridge/Function/InstallSkyBridge/Function/ResolveLandDisabled
 */

/**
 * Whether Land's customisations are disabled. True when `Disable` is
 * `"true"`, `true` or `"1"` in `import.meta.env` (Vite define from Sky's
 * `astro.config.ts`), or `"1"` / `"true"` in `localStorage`.
 */
const ResolveLandDisabled = (): boolean => {
	try {
		// Static dotted read so Vite's `import.meta.env.Disable` define folds.
		if (typeof import.meta.env === "object") {
			const Flag = import.meta.env.Disable;

			if (Flag === "true" || Flag === true || Flag === "1") return true;
		}
	} catch {
		/* no-op */
	}

	try {
		if (typeof localStorage !== "undefined") {
			const Stored = localStorage.getItem("Disable");

			if (Stored === "1" || Stored === "true") return true;
		}
	} catch {
		/* no-op */
	}

	return false;
};

export default ResolveLandDisabled;
