/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/Editor/HandleEditorApplyEdits.ts: handles `sky://editor/applyEdits` (fire-and-forget): applies grouped entries and Mountain raw text edits through ApplyEntriesToModels.
 *
 * @module Bridge/InstallEditorAndOutput/Function/Editor/HandleEditorApplyEdits
 */

import { RecordEffect } from "@codeeditorland/common/Target/Function/EffectLedger.js";

import { SkyEditorAndOutputAdapter } from "../../../../../../Generated/Bridge/SkyBridgeAdapters/EditorAndOutput.js";

import { ShouldYieldToStockRenderer } from "../../../StockEffect.js";

import ApplyEntriesToModels from "../Edit/ApplyEntriesToModels.js";

// Fire-and-forget sibling of `sky://workspace/applyEdit` - same
// IBulkEditService / direct-model apply path, no round-trip resolve.
// Accepts grouped entries `{ edits: [{ resource|uri, edits|textEdits }] }`
// (probe/legacy) and Mountain's `{ uri, edits: [rawTextEdit] }` shape
// (`tryApplyEdits`, `WorkspaceProvider` and legacy `ApplyEdit` emit raw
// edits with one top-level `uri`).
/** Handles one `sky://editor/applyEdits` payload. */
export default async (Payload: any): Promise<void> => {
	// Fire-and-forget sibling of the stock `$tryApplyEdits` mutation: an
	// ext-host duplicate must not apply the same entries a second time.
	// Mountain/Wind-origin frames still apply here.
	if (
		ShouldYieldToStockRenderer(
			Payload,

			SkyEditorAndOutputAdapter.EffectPolicy,

			SkyEditorAndOutputAdapter.NativeExtensionHostOwns(),
		)
	) {
		return;
	}

	const RawEdits: any[] = Array.isArray(Payload)
		? Payload
		: Array.isArray(Payload?.edits)
			? Payload.edits
			: [];

	if (!RawEdits.length) return;

	const SharedResource =
		Payload && !Array.isArray(Payload)
			? (Payload.resource ?? Payload.uri ?? null)
			: null;

	const Entries: any[] = [];

	let RawBatch: any[] = [];

	const FlushRawBatch = (): void => {
		if (RawBatch.length === 0) return;

		Entries.push({ edits: RawBatch, resource: SharedResource });

		RawBatch = [];
	};

	for (const Entry of RawEdits) {
		if (!Entry || typeof Entry !== "object") continue;

		if (
			Entry.resource === undefined &&
			Entry.uri === undefined &&
			Entry.edits === undefined &&
			Entry.textEdits === undefined &&
			Entry.textEdit === undefined &&
			Entry.oldResource === undefined &&
			Entry.newResource === undefined &&
			Entry._type === undefined &&
			Entry.type === undefined &&
			(Entry.range !== undefined || Entry._range !== undefined) &&
			SharedResource
		) {
			RawBatch.push(Entry);
		} else {
			FlushRawBatch();

			Entries.push(Entry);
		}
	}

	FlushRawBatch();

	if (Entries.length === 0) return;

	// Runtime effect ledger: one EditApplied effect per fire-and-forget
	// apply that applied, correlated by the frame's correlation id when
	// present, else by the target resource URI.
	if ((await ApplyEntriesToModels(Entries)).Applied) {
		const Correlation =
			Payload?.correlationID ??
			Payload?.CorrelationID ??
			Payload?.correlationId ??
			Payload?.RequestIdentifier ??
			SharedResource ??
			"editor/applyEdits";

		RecordEffect("EditApplied", {
			id: String(SharedResource ?? Correlation),

			requestId: String(Correlation),
		});
	}
};
