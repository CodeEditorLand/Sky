/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/CustomEditor/UnregisterCustomEditorSurface.ts: drops one live outline/navigation surface from the fan-out registry.
 *
 * @module Bridge/InstallWebView/Function/CustomEditor/UnregisterCustomEditorSurface
 */

import type WebViewRuntime from "../../Type/WebViewRuntime.js";
import CustomEditorModelKey from "./CustomEditorModelKey.js";

/** Drops one live outline/navigation surface from the fan-out registry. */
export default (
	Runtime: WebViewRuntime,
	ResourceURI: string,
	ViewType: string,
	Surface: any,
): void => {
	const Key = CustomEditorModelKey(ResourceURI, ViewType);

	const SurfaceSet = Runtime.CustomEditorSurfaces.get(Key);

	if (!SurfaceSet) return;

	SurfaceSet.delete(Surface);

	if (SurfaceSet.size === 0) Runtime.CustomEditorSurfaces.delete(Key);
};
