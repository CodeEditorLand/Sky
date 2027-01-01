/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Function/Metadata/RefreshMetadataThrottled.ts: refreshes metadata at most once per second while providers are used.
 *
 * @module Bridge/InstallLanguageFeatures/Function/Metadata/RefreshMetadataThrottled
 */

import { SystemClock } from "@codeeditorland/common/Target/Function/Clock.js";

import RefreshMetadata from "./RefreshMetadata.js";

import type LanguageFeatureRuntime from "../../Type/LanguageFeatureRuntime.js";

/** Refreshes metadata at most once per second while providers are used. */
export default (Runtime: LanguageFeatureRuntime): void => {
	const Now = SystemClock.Uptime();

	if (Now - Runtime.LastMetadataRefresh < 1000) return;

	Runtime.LastMetadataRefresh = Now;

	void RefreshMetadata(Runtime);
};
