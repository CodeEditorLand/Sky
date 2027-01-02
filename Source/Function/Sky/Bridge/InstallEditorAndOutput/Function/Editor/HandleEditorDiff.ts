/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/Editor/HandleEditorDiff.ts: handles `sky://editor/diff`: opens a `vscode.diff` editor for the positional resource arguments and resolves the view column.
 *
 * @module Bridge/InstallEditorAndOutput/Function/Editor/HandleEditorDiff
 */

import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import { SkyEditorAndOutputAdapter } from "../../../../../../Generated/Bridge/SkyBridgeAdapters/EditorAndOutput.js";

import { ShouldYieldToStockRenderer } from "../../../StockEffect.js";

import type EditorAndOutputRuntime from "../../Type/EditorAndOutputRuntime.js";

// `sky://editor/diff` - opened by the vscode.diff / $scm:openDiff
// Mountain effect arm when the user clicks a staged or unstaged file
// in the SCM sidebar. The vscode.git extension calls:
//   commands.executeCommand("vscode.diff", leftUri, rightUri, title, opts?)
// Mountain serialises all four positional args as a JSON array and
// sends them here as a round-trip request (RequestIdentifier +
// Payload). We must call ResolveUIRequest on completion so the
// extension's awaited promise resolves.
//
// Payload shape (array): [leftUri, rightUri, title?, options?]
//   leftUri  - the "before" side (e.g. git:// scheme, HEAD content)
//   rightUri - the "after"  side (working-tree or index file URI)
//   title    - optional string label for the editor tab
//   options  - optional { preview, viewColumn, ... }
export default async (
	Runtime: EditorAndOutputRuntime,

	RawPayload: any,
): Promise<void> => {
	const { GetWorkbench, BuildOpenArg, ResolveUIRequest } = Runtime.Dependencies;

	const RequestIdentifier = RawPayload?.RequestIdentifier;

	const Payload = RawPayload?.Payload ?? RawPayload;

	// Ext-host duplicate of the stock `vscode.diff` command execution:
	// drop it without opening the diff twice; the stock renderer replies.
	if (
		ShouldYieldToStockRenderer(
			RawPayload,

			SkyEditorAndOutputAdapter.EffectPolicy,

			SkyEditorAndOutputAdapter.NativeExtensionHostOwns(),
		)
	) {
		return;
	}

	// Payload is the raw positional-args array from the extension call.
	// Mountain wraps it: { RequestIdentifier, Payload: [left, right, title?, opts?] }
	// but may also arrive unwrapped as a bare array for fire-and-forget paths.
	const Args: unknown[] = Array.isArray(Payload)
		? Payload
		: Array.isArray(Payload?.args)
			? Payload.args
			: [];

	const LeftURI = Args[0] ?? null;

	const RightURI = Args[1] ?? null;

	const Title = typeof Args[2] === "string" ? Args[2] : undefined;

	const Options =
		Args[3] != null && typeof Args[3] === "object"
			? (Args[3] as Record<string, unknown>)
			: {};

	const ViewColumn = (Options as any)?.viewColumn ?? null;

	try {
		const Wb = GetWorkbench();

		if (Wb && LeftURI != null && RightURI != null) {
			await Wb.commands.executeCommand(
				"vscode.diff",

				BuildOpenArg(LeftURI),

				BuildOpenArg(RightURI),

				Title,

				{ viewColumn: ViewColumn, preview: true, ...Options },
			);
		}

		if (RequestIdentifier) {
			void ResolveUIRequest(RequestIdentifier, {
				viewColumn: ViewColumn,
			});
		}
	} catch (Error) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			"[SkyBridge] vscode.diff failed",

			{
				Detail:
					Error instanceof Error ? Error.message : String(Error),
				Source: "InstallEditorAndOutput.ts:2259",
				Tag: "sky-bridge",
			},
		);

		if (RequestIdentifier) {
			void ResolveUIRequest(RequestIdentifier, null);
		}
	}
};
