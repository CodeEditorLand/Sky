/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Function/Register/DisposeRegistrations.ts: disposes every retained registration once.
 *
 * @module Bridge/InstallLanguageFeatures/Function/Register/DisposeRegistrations
 */

import type LanguageFeatureRuntime from "../../Type/LanguageFeatureRuntime.js";

/** Dispose every retained registration once. */
export default (Runtime: LanguageFeatureRuntime): void => {
	for (const Registration of Runtime.Registrations.splice(0)) {
		try {
			Registration?.dispose?.();
		} catch {
			/* the registry may already be torn down */
		}
	}
};
