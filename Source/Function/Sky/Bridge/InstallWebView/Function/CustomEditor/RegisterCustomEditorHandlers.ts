/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/CustomEditor/RegisterCustomEditorHandlers.ts: registers the custom-editor registration and unregistration channels.
 *
 * @module Bridge/InstallWebView/Function/CustomEditor/RegisterCustomEditorHandlers
 */

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import type WebViewRuntime from "../../Type/WebViewRuntime.js";

import HandleWebviewRegisterCustomEditor from "./HandleWebviewRegisterCustomEditor.js";

import HandleWebviewUnregisterCustomEditor from "./HandleWebviewUnregisterCustomEditor.js";

export default async (Runtime: WebViewRuntime): Promise<void> => {
	const Register = Runtime.Dependencies.Register;

	// ---- Custom editors ----
	// Mountain emits `sky://webview/registerCustomEditor` with payload
	// `{ method: "webview.registerCustomEditor", handle: <number>,
	//    args: [Handle, ViewType, Options] }` from
	// `Track/Effect/CreateEffectForRequest/Webview/CreateEffect.rs`. We fan out
	// the CustomEvent for any Sky-side observer, register the viewType
	// capabilities with `ICustomEditorService` so the "Open With..." menu
	// surfaces it, and also register matching globs with
	// `IEditorResolverService` as a fallback. Save/revert/undo/redo travel
	// through the `webview.customEditor.*` effects (see
	// `CreateCustomEditorModel` above); outline/navigation use the mapped
	// Cocoon reverse routes once the input resolves.
	await Register(SkyEvent.WebviewRegisterCustomEditor, (Payload: any) =>
		HandleWebviewRegisterCustomEditor(Runtime, Payload),
	);

	await Register(SkyEvent.WebviewUnregisterCustomEditor, (Payload: any) =>
		HandleWebviewUnregisterCustomEditor(Runtime, Payload),
	);
};
