/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/Inset/ReviveInsetContentOptions.ts: translates ext-host webview options into the workbench `contentOptions` shape.
 *
 * @module Bridge/InstallEditorOperations/Function/Inset/ReviveInsetContentOptions
 */

import type EditorOperationsRuntime from "../../Type/EditorOperationsRuntime.js";
import ReviveInsetURI from "./ReviveInsetURI.js";

/** Translates ext-host webview options into the workbench `contentOptions` shape. */
export default (Runtime: EditorOperationsRuntime, Options: any): any => {
	const Source = Options && typeof Options === "object" ? Options : {};

	return {
		allowForms: Source.enableForms ?? Source.allowForms,

		allowScripts: Source.enableScripts ?? Source.allowScripts,

		enableCommandUris: Source.enableCommandUris,

		forwardUntrustedKeypressEvents: true,

		localResourceRoots: Array.isArray(Source.localResourceRoots)
			? Source.localResourceRoots.map((Value: any) =>
					ReviveInsetURI(Runtime, Value),
				)
			: undefined,

		portMapping: Source.portMapping,
	};
};
