/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/Fallback/RegisterFallbackListeners.ts: registers the non-native fallback DOM event listeners for close, kernel pulls and renderer messages
 *
 * @module Bridge/InstallNotebooks/Function/Fallback/RegisterFallbackListeners
 */

import HandleCloseEvent from "./HandleCloseEvent.js";

import HandleKernelSourceActionsEvent from "./HandleKernelSourceActionsEvent.js";

import HandlePostRendererMessageEvent from "./HandlePostRendererMessageEvent.js";

import HandleVariablesEvent from "./HandleVariablesEvent.js";

/** Registers the non-native fallback DOM event listeners. */
const RegisterFallbackListeners = (): void => {
	if (typeof document === "undefined") return;

	document.addEventListener("cel:notebook:close", HandleCloseEvent);

	document.addEventListener(
		"cel:notebook:kernel-source-actions",

		HandleKernelSourceActionsEvent,
	);

	document.addEventListener("cel:notebook:variables", HandleVariablesEvent);

	document.addEventListener(
		"cel:notebook:post-renderer-message",

		HandlePostRendererMessageEvent,
	);
};

export default RegisterFallbackListeners;

