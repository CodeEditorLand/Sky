/**
 * # Sky/Source/Function/Sky/Bridge/InstallTreeView/Function/TreeItemHandles.ts: normalises selected items or handles into handles.
 *
 * @module Bridge/InstallTreeView/Function/TreeItemHandles
 */

/** Normalise selected items or handles into a list of tree item handles. */
export default (Raw: unknown): string[] => {

	const List = Array.isArray(Raw) ? Raw : Raw === undefined ? [] : [Raw];

	const Handles: string[] = [];

	for (const Entry of List) {
		if (typeof Entry === "string" && Entry.length > 0) {
			Handles.push(Entry);

			continue;
		}

		const Handle = (Entry as { handle?: unknown } | null | undefined)

			?.handle;

		if (typeof Handle === "string" && Handle.length > 0) {
			Handles.push(Handle);
		}
	}

	return Handles;
};
