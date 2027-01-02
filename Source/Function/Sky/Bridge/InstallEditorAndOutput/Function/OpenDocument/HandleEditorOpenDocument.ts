/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/OpenDocument/HandleEditorOpenDocument.ts: handles `sky://editor/openDocument`: routes external schemes to nativeHost:openExternal and file/untitled schemes to `_workbench.open`.
 *
 * @module Bridge/InstallEditorAndOutput/Function/OpenDocument/HandleEditorOpenDocument
 */

import { IsExternalOpenScheme } from "@codeeditorland/common/Generated/URISchemeRegistry/Constants.js";
import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import { SkyEditorAndOutputAdapter } from "../../../../../../Generated/Bridge/SkyBridgeAdapters/EditorAndOutput.js";

import { ShouldYieldToStockRenderer } from "../../../StockEffect.js";

import type EditorAndOutputRuntime from "../../Type/EditorAndOutputRuntime.js";

import OpenDocumentScheme from "./OpenDocumentScheme.js";
import OpenDocumentTarget from "./OpenDocumentTarget.js";
import OpenDocumentURIText from "./OpenDocumentURIText.js";
import OpenExternalURI from "./OpenExternalURI.js";

/** Handles one `sky://editor/openDocument` payload. */
export default async (
	Runtime: EditorAndOutputRuntime,

	RawPayload: any,
): Promise<void> => {
	const { GetWorkbench, BuildOpenArg, ResolveUIRequest } = Runtime.Dependencies;

	// Round-trip requests from Mountain's WindowUI arrive wrapped as
	// `{ RequestIdentifier, Payload }`; deep-link/workspace emitters send the
	// bare `{ uri, viewColumn }` object. Normalize both shapes.
	const RequestIdentifier =
		typeof RawPayload?.RequestIdentifier === "string"
			? RawPayload.RequestIdentifier
			: undefined;

	const Payload = RawPayload?.Payload ?? RawPayload;

	const URIValue = Array.isArray(Payload)
		? Payload[0]
		: typeof Payload === "string"
			? Payload
			: (Payload?.uri ?? Payload?.[0] ?? null);

	const ViewColumn = Array.isArray(Payload)
		? (Payload[1]?.viewColumn ?? Payload[1] ?? null)
		: typeof Payload === "string"
			? null
			: (Payload?.viewColumn ?? Payload?.[1]?.viewColumn ?? null);

	let Resolved = false;

	const Resolve = (Result: unknown): void => {
		if (Resolved) return;

		Resolved = true;

		if (RequestIdentifier) {
			void ResolveUIRequest(RequestIdentifier, Result);
		}
	};

	// Typed provenance: a stamped ext-host open is the duplicate of the raw
	// `$openDocument` the stock renderer already handled over the native
	// relay. Drop it without fabricating `false`: the stock renderer owns
	// the real open result and settles the round trip. Wind / Mountain
	// frames open here; unstamped legacy frames are Mountain-compatible
	// (descriptor compatibility) and open here without shape sniffing.
	if (
		ShouldYieldToStockRenderer(
			RawPayload,

			SkyEditorAndOutputAdapter.EffectPolicy,

			SkyEditorAndOutputAdapter.NativeExtensionHostOwns(),
		)
	) {
		return;
	}

	try {
		const URIString = OpenDocumentURIText(URIValue);

		if (!URIString) {
			Resolve(false);

			return;
		}

		if (IsExternalOpenScheme(OpenDocumentScheme(URIString))) {
			// Routed(External): the OS opener owns the URI; no editor tab.
			const Opened = await OpenExternalURI(Runtime, URIString);

			Resolve(Opened);

			return;
		}

		// Routed(Editor): file, untitled and other schemes open in the
		// workbench. `vscode.open` is the renderer-side partial command that
		// forwards only the URI, so call `_workbench.open` with the
		// converted `[EditorGroupColumn, TextEditorOpenOptions]` pair and
		// fall back to the partial command on older workbenches. Fire the
		// open without blocking the resolve so a slow workbench command
		// cannot leave Mountain's UI request pending.
		const Wb = GetWorkbench();

		if (!Wb) {
			Resolve(false);

			return;
		}

		const Target = BuildOpenArg(OpenDocumentTarget(URIValue));

		void Promise.resolve(
			Wb.commands.executeCommand("_workbench.open", Target, [
				ViewColumn === null
					? -1
					: ViewColumn >= 1
						? ViewColumn - 1
						: ViewColumn,

				{ preserveFocus: false },
			]),
		)
			.catch(() =>
				Promise.resolve(
					Wb.commands.executeCommand(
						"vscode.open",

						Target,

						ViewColumn === null ? undefined : ViewColumn,
					),
				),
			)
			.catch(() => {});

		Resolve(true);
	} catch (Error) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			"[SkyBridge] openDocument failed",

			{
				Detail:
					Error instanceof Error ? Error.message : String(Error),
				Source: "InstallEditorAndOutput.ts:1182",
				Tag: "sky-bridge",
			},
		);

		Resolve(false);
	}
};
