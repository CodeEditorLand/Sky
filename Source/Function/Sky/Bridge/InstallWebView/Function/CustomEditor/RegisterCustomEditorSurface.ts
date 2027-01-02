/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/CustomEditor/RegisterCustomEditorSurface.ts: registers one live outline/navigation surface for a custom-editor document.
 *
 * @module Bridge/InstallWebView/Function/CustomEditor/RegisterCustomEditorSurface
 */

import type WebViewRuntime from "../../Type/WebViewRuntime.js";
import CustomEditorModelKey from "./CustomEditorModelKey.js";

/** Registers one live outline/navigation surface for a custom-editor document. */
export default (
	Runtime: WebViewRuntime,
	ResourceURI: string,
	ViewType: string,
	Surface: any,
): void => {
	const Key = CustomEditorModelKey(ResourceURI, ViewType);

	const SurfaceSet = Runtime.CustomEditorSurfaces.get(Key) ?? new Set<any>();

	SurfaceSet.add(Surface);

	Runtime.CustomEditorSurfaces.set(Key, SurfaceSet);
};
