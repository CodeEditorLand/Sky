/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/Workspace/HandleWorkSpaceApplyEdit.ts: handles `sky://workspace/applyEdit`: normalizes a workspace edit into ordered text batches and file operations, applies them and resolves the real result.
 *
 * @module Bridge/InstallEditorAndOutput/Function/Workspace/HandleWorkSpaceApplyEdit
 */

import { RecordEffect } from "@codeeditorland/common/Target/Function/EffectLedger.js";
import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import { SkyEditorAndOutputAdapter } from "../../../../../../Generated/Bridge/SkyBridgeAdapters/EditorAndOutput.js";

import { ShouldYieldToStockRenderer } from "../../../StockEffect.js";

import type EditorAndOutputRuntime from "../../Type/EditorAndOutputRuntime.js";

import ApplyEntriesToModels from "../Edit/ApplyEntriesToModels.js";

import type TextEntry from "../../Type/TextEntry.js";
import type WorkspaceOperation from "../../Type/WorkspaceOperation.js";

import ApplyFileOperation from "./ApplyFileOperation.js";
import NormalizeWorkspaceURI from "./NormalizeWorkspaceURI.js";
import PushTextEdit from "./PushTextEdit.js";

// `applyEdit` round-trip - Mountain blocks the extension's awaited
// promise until we resolve. Applies a WorkspaceEdit by routing
// each resource's text edits to the matching Monaco text model via
// IBulkEditService (if available) or direct model operations.
/** Handles one `sky://workspace/applyEdit` round-trip payload. */
export default async (
	Runtime: EditorAndOutputRuntime,

	RawPayload: any,
): Promise<void> => {
	const { Invoke, ResolveUIRequest } = Runtime.Dependencies;

	const RequestIdentifier =
		typeof RawPayload?.RequestIdentifier === "string"
			? RawPayload.RequestIdentifier
			: undefined;

	const Payload = RawPayload?.Payload ?? RawPayload;

	if (!RequestIdentifier) return;

	// Ext-host duplicate of the stock `MainThreadBulkEdits` apply:
	// drop it without fabricating `true`. The stock renderer owns the
	// real applied result and settles the round trip. Mountain/Wind
	// requests apply here and resolve the real result.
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
		// Normalize WorkspaceEdit to an ordered list of contiguous text
		// batches and file operations. Handles multiple wire shapes:
		//  1. { edits: [{resource|uri, edits|textEdits}] } - grouped entries
		//  2. { edits: [{resource, textEdit, versionId, metadata}] } - flat upstream text edits
		//  3. { edits: [{oldResource?, newResource?, options?, metadata?}] } - flat upstream file edits
		//  4. { _edits: [{_type, uri, edit|textEdit}] } - extHostTypes.WorkspaceEdit internal
		//  5. Raw array of entries

		const Operations: WorkspaceOperation[] = [];


		const RawEditsSource: any[] = Array.isArray(Payload?.edits)
			? Payload.edits
			: Array.isArray(Payload?._edits)
				? Payload._edits
				: Array.isArray(Payload)
					? Payload
					: [];

		for (const E of RawEditsSource) {
			if (!E) continue;

			// extHostTypes.WorkspaceEdit serialized format:
			// FileEditType.Text = 2: { _type: 2, uri, edit: TextEdit{_range, _newText}, metadata }
			// FileEditType.File = 1: { _type: 1, from?, to?, options, metadata }
			// Legacy format: { resource|uri, edits|textEdits: [] }
			if (
				typeof E._type === "number" ||
				typeof E._type === "string"
			) {
				if (Number(E._type) === 2) {
					// Text edit: keep the raw TextEdit (`_range`/`_newText`
					// or `range`/`newText`); ApplyEntriesToModels converts
					// it to the upstream 1-based TextEdit shape.
					const URI = NormalizeWorkspaceURI(E.uri);

					const RawEdit = E.edit ?? E.textEdit;

					if (URI && RawEdit) {
						PushTextEdit(Operations, URI, RawEdit, {
							metadata: E.metadata,
							versionId:
								typeof E.versionId === "number"
									? E.versionId
									: undefined,
						});
					}
				}

				if (Number(E._type) === 1) {
					// File operation (rename/create/delete); applied in
					// ext-host order relative to the surrounding text edits.
					Operations.push({ kind: "file", op: E });
				}
			} else {
				// Flat upstream file edits and legacy typed file
				// operations: { oldResource?, newResource?, options?,
				// metadata? } / { type, uri?, oldUri?, newUri? }.
				if (
					E.oldResource !== undefined ||
					E.newResource !== undefined ||
					typeof E.type === "string" ||
					E.from !== undefined ||
					E.to !== undefined
				) {
					Operations.push({ kind: "file", op: E });

					continue;
				}

				const Resource = E.resource ?? E.uri;

				const Edits = Array.isArray(E.edits)
					? E.edits
					: Array.isArray(E.textEdits)
						? E.textEdits
						: E.textEdit && typeof E.textEdit === "object"
							? [E.textEdit]
							: [];

				if (Resource && Edits.length > 0) {
					const Last =
						Operations.length > 0
							? Operations[Operations.length - 1]
							: undefined;

					const Entry: TextEntry = {
						edits: Edits,
						resource: NormalizeWorkspaceURI(Resource),
					};

					if (E.metadata !== undefined)
						Entry.metadata = E.metadata;

					if (typeof E.versionId === "number")
						Entry.versionId = E.versionId;

					(Last?.kind === "text"
						? Last.entries
						: (() => {
								const Created: TextEntry[] = [];

								Operations.push({
									entries: Created,
									kind: "text",
								});

								return Created;
							})()
					).push(Entry);
				}
			}
		}

		// Legacy `fileEdits` list has no interleaved text edits; append it
		// after the `_edits`/`edits` stream.
		if (Array.isArray(Payload?.fileEdits)) {
			for (const FileOp of Payload.fileEdits) {
				if (FileOp) {
					Operations.push({ kind: "file", op: FileOp });
				}
			}
		}


		let AppliedAll = true;

		for (const Operation of Operations) {
			if (Operation.kind === "text") {
				if (
					!(await ApplyEntriesToModels(Operation.entries))
						.Applied
				)
					AppliedAll = false;
			} else if (!(await ApplyFileOperation(Invoke, Operation.op))) {
				AppliedAll = false;
			}
		}

		// Runtime effect ledger: one WorkspaceEdit effect per round-trip
		// apply request that actually applied, correlated by the
		// request identifier. A duplicate application of the same
		// request increments the retained count.
		if (AppliedAll) {
			RecordEffect("WorkspaceEdit", {
				id: RequestIdentifier,

				requestId: RequestIdentifier,
			});
		}

		void ResolveUIRequest(RequestIdentifier, AppliedAll);
	} catch (Error) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			"[SkyBridge] applyEdit failed",

			{
				Detail:
					Error instanceof Error
						? Error.message
						: String(Error),
				Source: "InstallEditorAndOutput.ts:1928",
				Tag: "sky-bridge",
			},
		);

		void ResolveUIRequest(RequestIdentifier, false);
	}
};
