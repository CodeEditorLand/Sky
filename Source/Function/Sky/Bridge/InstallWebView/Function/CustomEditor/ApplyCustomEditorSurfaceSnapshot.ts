/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/CustomEditor/ApplyCustomEditorSurfaceSnapshot.ts: fans one Mountain outline/selection snapshot out to every live workbench surface for the document.
 *
 * @module Bridge/InstallWebView/Function/CustomEditor/ApplyCustomEditorSurfaceSnapshot
 */

import type WebViewRuntime from "../../Type/WebViewRuntime.js";

/**
 * Fans one Mountain outline/selection snapshot (`sky://editor/apply-text-edits`
 * mirrored to `cel:editor:applyEdits`) out to every live workbench surface
 * for the document.
 */
export default (Runtime: WebViewRuntime, Key: string, Detail: any): void => {
	const SurfaceSet = Runtime.CustomEditorSurfaces.get(Key);

	if (!SurfaceSet) return;

	for (const Surface of [...SurfaceSet]) {
		try {
			if (
				Detail?.outline &&
				typeof Detail.outline === "object" &&
				Surface?.outline
			) {
				Surface.outline.update(
					Detail.outline.version,

					Detail.outline.symbols,

					Detail.outline.active,
				);
			}

			if (Detail?.selection !== undefined && Surface?.navigation) {
				Surface.navigation.updateSelection(Detail.selection);
			}
		} catch {
			/* a broken surface must not break the working-copy model */
		}
	}
};
