/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/Inset/PaintInset.ts: paints one inset record as an editor view zone plus webview element.
 *
 * @module Bridge/InstallEditorOperations/Function/Inset/PaintInset
 */

import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";
import type EditorOperationsRuntime from "../../Type/EditorOperationsRuntime.js";
import DispatchEditorDOM from "../Bridge/DispatchEditorDOM.js";
import NotifyCocoon from "../Bridge/NotifyCocoon.js";
import FindInsetEditor from "./FindInsetEditor.js";
import NormalizeInsetExtensionID from "./NormalizeInsetExtensionID.js";
import ReviveInsetContentOptions from "./ReviveInsetContentOptions.js";
import ReviveInsetURI from "./ReviveInsetURI.js";

/** Paints one inset record as an editor view zone + webview element. */
export default (Runtime: EditorOperationsRuntime, Record: any): void => {
	const { GetServices } = Runtime.Dependencies;

	if (!Record || Record.painted) return;

	try {
		if (typeof document === "undefined") return;

		const Services = GetServices() as any;

		const WebviewService =
			ReadCelService<any>(CelServiceKey.WebviewService, Services) ??
			ReadCelService<any>(CelServiceKey.Webview, Services);

		if (
			!WebviewService ||
			typeof WebviewService.createWebviewElement !== "function"
		) {
			return;
		}

		const Editor = FindInsetEditor(Runtime, Record.editorId, Record.uri);

		if (!Editor || typeof Editor.changeViewZones !== "function") {
			return;
		}

		const ExtensionID = Record.extensionId;

		const Webview = WebviewService.createWebviewElement({
			contentOptions: ReviveInsetContentOptions(Runtime, Record.options),

			extension: ExtensionID
				? {
						id: NormalizeInsetExtensionID(ExtensionID),

						location: ReviveInsetURI(
							Runtime,
							Record.extensionLocation,
						),
					}
				: undefined,

			options: { enableFindWidget: false },

			title: undefined,
		});

		if (!Webview) return;

		const DomNode = document.createElement("div");

		DomNode.style.zIndex = "10";

		const Line = Number(Record.line);

		const Height = Number(Record.height);

		const Zone: any = {
			afterColumn: 1,

			afterLineNumber: Number.isFinite(Line) && Line > 0 ? Line : 1,

			domNode: DomNode,

			heightInLines: Number.isFinite(Height) && Height > 0 ? Height : 1,
		};

		let ZoneID: string | undefined;

		try {
			Editor.changeViewZones((Accessor: any) => {
				ZoneID = Accessor.addZone(Zone);
			});
		} catch {
			try {
				Webview.dispose?.();
			} catch {
				/* best-effort cleanup */
			}

			return;
		}

		Record.editor = Editor;

		Record.zoneID = ZoneID;

		Record.webview = Webview;

		try {
			Webview.mountTo?.(
				DomNode,

				Editor.getDomNode?.()?.ownerDocument?.defaultView ?? window,
			);
		} catch {
			/* mount failure leaves the zone empty; state still mirrors */
		}

		if (Record.html) {
			try {
				Webview.setHtml?.(String(Record.html));
			} catch {
				/* html failure is non-fatal */
			}
		}

		try {
			Record.messageListener = Webview.onMessage?.((Event: any) => {
				const Message = Event?.message;

				NotifyCocoon(
					Runtime,

					"ExtHostEditorInsets$onDidReceiveMessage",

					{
						handle: Record.handle,

						message: Message,

						shape: "ExtHostEditorInsets",
					},
				);

				DispatchEditorDOM("cel:editor:inset-message", {
					handle: Record.handle,

					message: Message,
				});
			});
		} catch {
			/* onMessage not available */
		}

		Record.painted = true;
	} catch {
		/* painting is best-effort; the state mirror and DOM events stay */
	}
};
