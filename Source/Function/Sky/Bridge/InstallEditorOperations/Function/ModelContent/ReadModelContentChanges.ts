/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/ModelContent/ReadModelContentChanges.ts: reads `model.getContentChanges()` when the runtime provides it, returning normalized versioned batches.
 *
 * @module Bridge/InstallEditorOperations/Function/ModelContent/ReadModelContentChanges
 */

import NormalizeChanges from "./NormalizeChanges.js";

/**
 * Reads `model.getContentChanges()` when the runtime provides it.
 * Newer Monaco builds expose the accumulated event list there;
 * the vendored tree does not, so the accumulator below is primary
 * and this is a best-effort upgrade.
 */
export default (
	Model: any,

	FallbackVersion: number,

	AfterVersion: number | undefined,
): Array<{ changes: any[]; version: number }> | null => {
	if (typeof Model?.getContentChanges !== "function")
		return null;

	try {
		const Raw = Model.getContentChanges();

		if (!Array.isArray(Raw) || !Raw.length) return null;

		// Shape A: array of event objects `{ changes, versionId }`.
		if (
			Raw[0] &&
			typeof Raw[0] === "object" &&
			Array.isArray(Raw[0].changes)
		) {
			const Batches = Raw.map((Entry: any) => ({
				changes: NormalizeChanges(Entry?.changes),
				version:
					typeof Entry?.versionId === "number"
						? Entry.versionId
						: typeof Entry?.version === "number"
							? Entry.version
							: FallbackVersion,
			})).filter(
				(Batch: { changes: any[]; version: number }) =>
					Batch.changes.length > 0 &&
					(AfterVersion === undefined ||
						Batch.version > AfterVersion),
			);

			return Batches.length ? Batches : null;
		}

		// Shape B: a flat array of changes.
		const Flat = NormalizeChanges(Raw);

		if (!Flat.length) return null;

		if (
			AfterVersion !== undefined &&
			FallbackVersion <= AfterVersion
		)
			return null;

		return [{ changes: Flat, version: FallbackVersion }];
	} catch {
		return null;
	}
};
