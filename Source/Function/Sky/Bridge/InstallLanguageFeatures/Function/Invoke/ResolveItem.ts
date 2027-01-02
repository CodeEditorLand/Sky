/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Function/Invoke/ResolveItem.ts: invokes a Mountain resolve channel with the provider handle and id.
 *
 * @module Bridge/InstallLanguageFeatures/Function/Invoke/ResolveItem
 */

import type LanguageFeatureRuntime from "../../Type/LanguageFeatureRuntime.js";
import InvokeFeature from "./InvokeFeature.js";

/** Invokes a Mountain resolve channel with the provider handle and id. */
export default async (
	Runtime: LanguageFeatureRuntime,

	Method: string,

	Handle: number | undefined,

	Field: string,

	ID: unknown,

	Token: any,
): Promise<any> => {
	if (Handle === undefined || ID === undefined || ID === null) return null;

	return InvokeFeature(
		Runtime,
		Method,
		{ handle: Handle, [Field]: ID },
		Token,
	);
};
