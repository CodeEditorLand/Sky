/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/ModelContent/FlushChanges.ts: sends the model content delta (or full text fallback) for one editor when its version changed.
 *
 * @module Bridge/InstallEditorOperations/Function/ModelContent/FlushChanges
 */

import type EditorOperationsRuntime from "../../Type/EditorOperationsRuntime.js";

import type ModelContentState from "../../Type/ModelContentState.js";

import MaxDeltaBytes from "../../Value/MaxDeltaBytes.js";

import ReadModelContentChanges from "./ReadModelContentChanges.js";
import SendFullContent from "./SendFullContent.js";

/** Sends the model content for `Ed` if its version changed since the last flush. */
export default (
	Runtime: EditorOperationsRuntime,

	State: ModelContentState,

	Ed: any,
): void => {
	const { Invoke } = Runtime.Dependencies;

	const Model = Ed?.getModel?.();

	const URI = Model?.uri?.toString?.();

	if (!URI) return;

	const Version = Model?.getVersionId?.() ?? 1;

	if (State.LastFlushedVersion.get(URI) === Version) {
		State.PendingBatches.delete(URI);

		State.ForceFull.delete(URI);

		return;
	}

	const PreviousVersion = State.LastFlushedVersion.get(URI);

	const Forced = State.ForceFull.has(URI);

	State.ForceFull.delete(URI);

	let Batches = State.PendingBatches.get(URI) ?? [];

	State.PendingBatches.delete(URI);

	// Prefer the runtime's accumulated changes when available; they
	// may be coalesced more tightly than our per-event accumulator.
	const RuntimeBatches = Forced
		? null
		: ReadModelContentChanges(
				Model,

				Version,

				PreviousVersion,
			);

	if (RuntimeBatches) Batches = RuntimeBatches;

	// Dedupe by version and drop empty batches; an empty list means
	// there is no safe delta to apply.
	const Seen = new Set<number>();

	Batches = Batches.filter((Batch) => {
		if (
			!Batch ||
			!Array.isArray(Batch.changes) ||
			!Batch.changes.length
		)
			return false;

		if (Seen.has(Batch.version)) return false;

		Seen.add(Batch.version);

		return true;
	});

	const ChangeCount = Batches.reduce(
		(Total, Batch) => Total + Batch.changes.length,

		0,
	);

	const DeltaBytes = Batches.reduce(
		(Total, Batch) =>
			Total +
			Batch.changes.reduce(
				(Sum, Change) =>
					Sum +
					(typeof Change?.text === "string"
						? Change.text.length
						: 0),

				0,
			),

		0,
	);

	// First flush has no trusted baseline in Mountain; empty or
	// oversized deltas fall back to full text.
	const UseDelta =
		PreviousVersion !== undefined &&
		!Forced &&
		Batches.length > 0 &&
		ChangeCount <= 2_048 &&
		DeltaBytes <= MaxDeltaBytes;

	State.LastFlushedVersion.set(URI, Version);

	if (!UseDelta) {
		SendFullContent(Runtime, Ed, URI, Version);

		return;
	}

	// A failed delta must not silently drop the edit: resend the
	// full text for the same version.
	Invoke("MountainIPCInvoke", {
		method: "sky:model:contentChanged",
		params: [
			Batches.length === 1
				? {
						changes: Batches[0]!.changes,

						uri: URI,

						version: Version,
					}
				: ({
						batches: Batches.map((Batch) => ({
							changes: Batch.changes,
							version: Batch.version,
						})),

						uri: URI,

						version: Version,
					} satisfies any),
		],
	}).catch(() => {
		SendFullContent(Runtime, Ed, URI, Version);
	});
};
