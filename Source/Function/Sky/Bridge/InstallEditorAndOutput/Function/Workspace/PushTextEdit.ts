/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/Workspace/PushTextEdit.ts: appends one text edit to the current contiguous text batch of a parsed workspace edit.
 *
 * @module Bridge/InstallEditorAndOutput/Function/Workspace/PushTextEdit
 */

import type TextEntry from "../../Type/TextEntry.js";

import type WorkspaceOperation from "../../Type/WorkspaceOperation.js";

/** Appends one text edit to the current contiguous text batch. */
export default (
	Operations: WorkspaceOperation[],

	Resource: unknown,

	Edit: unknown,

	Details?: { metadata?: unknown; versionId?: number },
): void => {
	const StoredEdit =
		Edit &&
		typeof Edit === "object" &&
		(Details?.metadata !== undefined ||
			Details?.versionId !== undefined)
			? {
					...(Edit as Record<string, unknown>),

					...(Details.metadata !== undefined &&
					(Edit as any).metadata === undefined
						? { metadata: Details.metadata }
						: {}),

					...(Details.versionId !== undefined &&
					typeof (Edit as any).versionId !== "number"
						? { versionId: Details.versionId }
						: {}),
				}
			: Edit;

	const Last =
		Operations.length > 0
			? Operations[Operations.length - 1]
			: undefined;

	const Batch =
		Last?.kind === "text"
			? Last.entries
			: (() => {
					const Created: TextEntry[] = [];

					Operations.push({
						entries: Created,
						kind: "text",
					});

					return Created;
				})();

	const KeyOf = (Value: unknown): string =>
		typeof Value === "string"
			? Value
			: JSON.stringify(Value);

	const Key = KeyOf(Resource);

	const Existing = Batch.find(
		(Each) => KeyOf(Each.resource) === Key,
	);

	if (Existing) {
		Existing.edits.push(StoredEdit);

		if (
			Existing.metadata === undefined &&
			Details?.metadata !== undefined
		)
			Existing.metadata = Details.metadata;

		if (
			Existing.versionId === undefined &&
			Details?.versionId !== undefined
		)
			Existing.versionId = Details.versionId;
	} else {
		const Entry: TextEntry = {
			edits: [StoredEdit],
			resource: Resource,
		};

		if (Details?.metadata !== undefined)
			Entry.metadata = Details.metadata;

		if (Details?.versionId !== undefined)
			Entry.versionId = Details.versionId;

		Batch.push(Entry);
	}
};
