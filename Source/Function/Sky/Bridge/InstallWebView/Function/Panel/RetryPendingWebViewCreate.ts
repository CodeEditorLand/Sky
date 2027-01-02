/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/Panel/RetryPendingWebViewCreate.ts: retries one pending panel create after the workbench service may have appeared.
 *
 * @module Bridge/InstallWebView/Function/Panel/RetryPendingWebViewCreate
 */

import type WebViewRuntime from "../../Type/WebViewRuntime.js";

import MaterializeWebViewPanel from "./MaterializeWebViewPanel.js";

/** Retries one pending panel create after the workbench service may have appeared. */
export default (Runtime: WebViewRuntime, Handle: string | number): boolean => {
	let Key: string | number | undefined;

	if (Runtime.PendingWebViewCreates.has(Handle)) {
		Key = Handle;
	} else if (
		typeof Handle === "string" &&
		Handle !== "" &&
		Number.isFinite(Number(Handle)) &&
		Runtime.PendingWebViewCreates.has(Number(Handle))
	) {
		Key = Number(Handle);
	} else if (
		typeof Handle === "number" &&
		Runtime.PendingWebViewCreates.has(String(Handle))
	) {
		Key = String(Handle);
	}

	if (Key === undefined) return false;

	const Descriptor = Runtime.PendingWebViewCreates.get(Key)!;

	const Outcome = MaterializeWebViewPanel(Runtime, Descriptor);

	if (!Outcome.Materialized) return false;

	Runtime.PendingWebViewCreates.delete(Key);

	return true;
};
