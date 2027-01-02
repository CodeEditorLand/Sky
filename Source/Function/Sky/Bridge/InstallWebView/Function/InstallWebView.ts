/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/InstallWebView.ts: installs the webview panel, webview view and custom-editor handlers.
 *
 * @module Bridge/InstallWebView/Function/InstallWebView
 */

import type InstallWebViewDependencies from "../Type/InstallWebViewDependencies.js";

import CreateWebViewRuntime from "./CreateWebViewRuntime.js";

import RegisterPanelHandlers from "./Panel/RegisterPanelHandlers.js";

import RegisterViewHandlers from "./View/RegisterViewHandlers.js";

import RegisterRevealDisposeHandlers from "./Lifecycle/RegisterRevealDisposeHandlers.js";

import RegisterCustomEditorHandlers from "./CustomEditor/RegisterCustomEditorHandlers.js";

import RegisterSerializerHandlers from "./Serializer/RegisterSerializerHandlers.js";

/**
 * Installs the webview panel, webview view and custom-editor handlers.
 *
 * Stock `MainThreadWebview*`/`MainThreadCustomEditors` receive raw ext-host
 * frames and own webview panels, views, serializers and custom-editor
 * providers in the workbench. Sky keeps `cel:webview:*` DOM relays and the
 * Mountain-origin panel map, but does not open/register a second workbench
 * object for ext-host-originated flows: `WebviewCreate`,
 * `WebviewRegisterView`, `WebviewRegisterCustomEditor`,
 * `WebviewUnregisterCustomEditor`, `registerSerializer` and
 * `unregisterSerializer` relay the DOM mirror and return before touching
 * workbench services or parking state. The yield decision is the generated
 * `SkyWebViewAdapter.NativeExtensionHostOwns()` policy consequence of the
 * ownership rows (runtime native-RPC gate; non-native shells keep the Sky
 * webview/custom-editor fallback).
 */
export default async (Dependencies: InstallWebViewDependencies): Promise<void> => {
	const Runtime = CreateWebViewRuntime(Dependencies);

	await RegisterPanelHandlers(Runtime);

	await RegisterViewHandlers(Runtime);

	await RegisterRevealDisposeHandlers(Runtime);

	await RegisterCustomEditorHandlers(Runtime);

	await RegisterSerializerHandlers(Runtime);
};
