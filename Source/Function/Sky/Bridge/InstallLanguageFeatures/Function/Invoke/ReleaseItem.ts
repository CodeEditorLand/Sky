/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Function/Invoke/ReleaseItem.ts: releases a provider cache id through a Mountain release channel.
 *
 * @module Bridge/InstallLanguageFeatures/Function/Invoke/ReleaseItem
 */

import InvokeNotification from "./InvokeNotification.js";

import type LanguageFeatureRuntime from "../../Type/LanguageFeatureRuntime.js";

/** Releases a provider cache id through a Mountain release channel. */
export default (
	Runtime: LanguageFeatureRuntime,

	Method: string,

	Handle: number | undefined,

	ID: unknown,
): void => {
	if (Handle === undefined || ID === undefined || ID === null) return;

	InvokeNotification(Runtime, Method, { handle: Handle, id: ID });
};
