/**
 * # Sky/Source/Function/Sky/Bridge/InstallTreeView/Function/NormalizeTreeViewMessage.ts: normalises a wire tree message.
 *
 * @module Bridge/InstallTreeView/Function/NormalizeTreeViewMessage
 */

/** Normalise a wire tree message (string, null or MarkdownString-like) to text. */
export default (Raw: unknown): string | undefined => {

	if (Raw === null || Raw === undefined) return undefined;

	if (typeof Raw === "string") return Raw;

	if (typeof Raw === "object") {
		const Value = (Raw as { value?: unknown }).value;

		if (typeof Value === "string") return Value;
	}

	return undefined;
};
