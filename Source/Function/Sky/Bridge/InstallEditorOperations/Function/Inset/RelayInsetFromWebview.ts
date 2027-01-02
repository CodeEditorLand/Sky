/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/Inset/RelayInsetFromWebview.ts: relays the `cel:editor:inset-from-webview` DOM event to Cocoon as an inset message.
 *
 * @module Bridge/InstallEditorOperations/Function/Inset/RelayInsetFromWebview
 */

import type EditorOperationsRuntime from "../../Type/EditorOperationsRuntime.js";
import NotifyCocoon from "../Bridge/NotifyCocoon.js";

export default (Runtime: EditorOperationsRuntime): void => {
	// A Sky-side inset webview (or test harness) posts a message back to the
	// extension host through this DOM event. The `shape` marker keeps the bare
	// `$onDidReceiveMessage` route on the inset path.
	if (typeof window !== "undefined" && window.addEventListener) {
		window.addEventListener(
			"cel:editor:inset-from-webview",

			(Event: any) => {
				const Detail = Event?.detail ?? {};

				const Handle = String(Detail?.handle ?? "");

				if (!Handle) return;

				NotifyCocoon(
					Runtime,
					"ExtHostEditorInsets$onDidReceiveMessage",
					{
						handle: Handle,
						message: Detail?.message,
						shape: "ExtHostEditorInsets",
					},
				);
			},
		);
	}
};
