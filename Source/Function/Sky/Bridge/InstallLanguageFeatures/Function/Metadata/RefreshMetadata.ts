/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Function/Metadata/RefreshMetadata.ts: refreshes the wildcard providers' metadata from Mountain (deduplicated).
 *
 * @module Bridge/InstallLanguageFeatures/Function/Metadata/RefreshMetadata
 */

import type LanguageFeatureRuntime from "../../Type/LanguageFeatureRuntime.js";

import ApplyRegistrationMetadata from "./ApplyRegistrationMetadata.js";

/** Refreshes the wildcard providers' metadata from Mountain (deduplicated). */
export default (Runtime: LanguageFeatureRuntime): Promise<void> => {
	const Pending = Runtime.MetadataRefresh;

	if (Pending) return Pending;

	const Refresh = (async () => {
		try {
			ApplyRegistrationMetadata(
				Runtime,
				await Runtime.Invoke("MountainIPCInvoke", {
					method: "language:getRegistrationMetadata",
					params: [{}],
				}),
			);
		} catch {
			/* non-fatal: keep the conservative defaults */
		} finally {
			Runtime.MetadataRefresh = undefined;
		}
	})();

	Runtime.MetadataRefresh = Refresh;

	return Refresh;
};
