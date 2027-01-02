/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/Window/HandleWindowShowTextDocument.ts: handles `sky://window/showTextDocument`: normalizes position/options, opens the document and resolves the editor id.
 *
 * @module Bridge/InstallEditorAndOutput/Function/Window/HandleWindowShowTextDocument
 */

import { IsExternalOpenScheme } from "@codeeditorland/common/Generated/URISchemeRegistry/Constants.js";
import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import { SkyEditorAndOutputAdapter } from "../../../../../../Generated/Bridge/SkyBridgeAdapters/EditorAndOutput.js";

import { ShouldYieldToStockRenderer } from "../../../StockEffect.js";

import type EditorAndOutputRuntime from "../../Type/EditorAndOutputRuntime.js";

import OpenDocumentScheme from "../OpenDocument/OpenDocumentScheme.js";
import OpenDocumentTarget from "../OpenDocument/OpenDocumentTarget.js";
import OpenDocumentURIText from "../OpenDocument/OpenDocumentURIText.js";
import OpenExternalURI from "../OpenDocument/OpenExternalURI.js";
import ComputeEditorID from "./ComputeEditorID.js";

/** Handles one `sky://window/showTextDocument` round-trip payload. */
export default async (
	Runtime: EditorAndOutputRuntime,

	RawPayload: any,
): Promise<void> => {
	const { GetWorkbench, BuildOpenArg, ResolveUIRequest } = Runtime.Dependencies;

	const RequestIdentifier =
		typeof RawPayload?.RequestIdentifier === "string"
			? RawPayload.RequestIdentifier
			: undefined;

	const Payload = RawPayload?.Payload ?? RawPayload;

	const URIValue = Array.isArray(Payload)
		? (Payload[0]?.uri ?? Payload[0] ?? null)
		: typeof Payload === "string"
			? Payload
			: (Payload?.uri ?? null);

	const Options = Array.isArray(Payload)
		? Payload[1] && typeof Payload[1] === "object"
			? Payload[1]
			: {}
		: Payload && typeof Payload === "object"
			? Payload
			: {};

	const Nested =
		Options?.options && typeof Options.options === "object"
			? Options.options
			: {};

	const Position =
		typeof Options.position === "number"
			? Options.position
			: typeof Nested.position === "number"
				? Nested.position
				: undefined;

	const ViewColumn =
		typeof Options.viewColumn === "number"
			? Options.viewColumn
			: typeof Nested.viewColumn === "number"
				? Nested.viewColumn
				: Position !== undefined
					? Position >= 0
						? Position + 1
						: Position === -2
							? -2
							: null
					: null;

	const PreserveFocus =
		Options.preserveFocus === true || Nested.preserveFocus === true;

	const Pinned =
		typeof Options.pinned === "boolean"
			? Options.pinned
			: typeof Nested.pinned === "boolean"
				? Nested.pinned
				: typeof Options.preview === "boolean"
					? !Options.preview
					: typeof Nested.preview === "boolean"
						? !Nested.preview
						: undefined;

	const Selection = Options.selection ?? Nested.selection;

	let Resolved = false;

	const Resolve = (Result: unknown): void => {
		if (Resolved) return;

		Resolved = true;

		if (RequestIdentifier) {
			void ResolveUIRequest(RequestIdentifier, Result);
		}
	};

	// Ext-host duplicate of the stock `MainThreadTextEditors.$tryShowTextDocument`:
	// drop it without fabricating a partial editor result. The stock
	// renderer owns the real editor id/selection and settles the round trip.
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
		if (URIValue === null || URIValue === undefined) {
			Resolve(null);

			return;
		}

		const URIString = OpenDocumentURIText(URIValue);

		if (!URIString) {
			Resolve(null);

			return;
		}

		if (IsExternalOpenScheme(OpenDocumentScheme(URIString))) {
			Resolve(
				(await OpenExternalURI(Runtime, URIString))
					? { uri: URIString, viewColumn: ViewColumn }
					: null,
			);

			return;
		}

		const Wb = GetWorkbench();

		if (!Wb) {
			Resolve(null);

			return;
		}

		// `vscode.open` is only the renderer-side partial command (it
		// forwards the URI and drops the second argument), so call the
		// underlying `_workbench.open` with the converted
		// `[EditorGroupColumn, TextEditorOpenOptions]` pair that the
		// extension-host `vscode.open` API command would pass.
		const Position =
			ViewColumn === null
				? -1
				: ViewColumn >= 1
					? ViewColumn - 1
					: ViewColumn;

		const OpenOptions: Record<string, unknown> = {
			preserveFocus: PreserveFocus,
		};

		if (Selection !== undefined && Selection !== null) {
			OpenOptions["selection"] = Selection;
		}

		if (typeof Pinned === "boolean") OpenOptions["pinned"] = Pinned;

		const Target = BuildOpenArg(OpenDocumentTarget(URIValue));

		try {
			await Wb.commands.executeCommand("_workbench.open", Target, [
				Position,

				OpenOptions,
			]);
		} catch {
			// Older workbenches without `_workbench.open`: fall back to the
			// partial `vscode.open` command (URI only).
			await Wb.commands.executeCommand(
				"vscode.open",

				Target,

				ViewColumn === null ? undefined : ViewColumn,
			);
		}

		Resolve({
			editorId: ComputeEditorID(Runtime, URIValue),
			preserveFocus: PreserveFocus,
			uri: URIValue,
			viewColumn: ViewColumn,
		});
	} catch (Error) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			"[SkyBridge] showTextDocument failed",

			{
				Detail:
					Error instanceof Error ? Error.message : String(Error),
				Source: "InstallEditorAndOutput.ts:2171",
				Tag: "sky-bridge",
			},
		);

		Resolve(null);
	}
};
