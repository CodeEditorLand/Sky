/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/Edit/IsFileEditEntry.ts: whether an entry denotes a file operation rather than text edits.
 *
 * @module Bridge/InstallEditorAndOutput/Function/Edit/IsFileEditEntry
 */

/** Whether an entry denotes a file operation rather than text edits. */
export default (Entry: any): boolean => {
	if (
		Entry.oldResource !== undefined ||
		Entry.newResource !== undefined
	)
		return true;

	if (Entry._type !== undefined && Number(Entry._type) === 1)
		return true;

	return (
		typeof Entry.type === "string" &&
		["create", "rename", "move", "copy", "delete"].includes(
			Entry.type,
		)
	);
};
