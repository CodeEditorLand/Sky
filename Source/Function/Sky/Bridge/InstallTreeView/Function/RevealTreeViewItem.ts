/**
 * # Sky/Source/Function/Sky/Bridge/InstallTreeView/Function/RevealTreeViewItem.ts: reveals a loaded item with select/focus/expand options.
 *
 * @module Bridge/InstallTreeView/Function/RevealTreeViewItem
 */

import type CelTreeViewDescriptor from "../Interface/CelTreeViewDescriptor.js";

import FindTreeItemByHandle from "./FindTreeItemByHandle.js";

/** Reveal a loaded item, expanding ancestors and honouring select/focus/expand. */
export default (
	TreeView: CelTreeViewDescriptor,

	Handle: string,

	Options: unknown,
): boolean => {

	const Item = FindTreeItemByHandle(TreeView, Handle);

	if (!Item) return false;

	const RawOptions = (Options ?? {}) as {
		select?: unknown;

		focus?: unknown;

		expand?: unknown;
	};

	const Parents: any[] = [];

	for (
		let Parent = (Item as { parent?: any }).parent;
		Parent && Parent.handle && String(Parent.handle) !== "0";
		Parent = Parent.parent
	) {
		Parents.push(Parent);
	}

	Parents.reverse();

	const Expand = (Items: unknown[]) => {
		try {
			const Result = TreeView.expand?.(Items);

			if (
				Result &&
				typeof (Result as Promise<unknown>).catch === "function"
			) {
				(Result as Promise<unknown>).catch(() => {});
			}
		} catch {
			/* swallow - one failed expansion must not abort reveal */
		}
	};

	for (const Parent of Parents) Expand([Parent]);

	try {
		const Result = TreeView.reveal?.(Item);

		if (
			Result &&
			typeof (Result as Promise<unknown>).catch === "function"
		) {
			(Result as Promise<unknown>).catch(() => {});
		}
	} catch {
		/* swallow */
	}

	if (RawOptions.select === true) {
		try {
			TreeView.setSelection?.([Item]);
		} catch {
			/* swallow */
		}
	}

	if (RawOptions.focus === true) {
		try {
			TreeView.setFocus?.(Item);
		} catch {
			/* swallow */
		}
	}

	let Levels =
		typeof RawOptions.expand === "number"
			? RawOptions.expand
			: RawOptions.expand === true
				? 1
				: 0;

	Levels = Math.min(Math.max(Levels, 0), 3);

	let Frontier: any[] = [Item];

	while (Levels > 0 && Frontier.length > 0) {
		Expand(Frontier);

		const Next: any[] = [];

		for (const Each of Frontier) {
			if (Array.isArray(Each?.children)) Next.push(...Each.children);
		}

		Frontier = Next;

		Levels -= 1;
	}

	return true;
};
