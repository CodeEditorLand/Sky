/**
 * # Sky/Source/Function/Sky/Bridge/InstallTreeView.ts: two-way bridge between workbench tree views and Mountain's `tree:getChildren` IPC.
 *
 * @module Bridge/InstallTreeView
 *
 * ## Contract
 *
 * - Default export `(Dependencies) -> Promise<void>` listens for `cel:tree-view:create`, `cel:tree-view:dispose` and `cel:tree-view:reveal` DOM events and attaches, clears or reveals on `__CEL_SERVICES__.TreeViewByViewId(viewId)`.
 * - `ProvideChildren(ViewID, Element?)` invokes `MountainIPCInvoke` with `Channel.TreeGetChildren` and `{ treeViewHandle, viewId }`, converts each raw item with `ToTreeItem`, skips malformed items individually, emits `cel:tree-view:items` through `Relay`, and returns the items.
 * - `AttachToDescriptor` keeps an existing `dataProvider`, otherwise assigns one whose `getChildren` calls `ProvideChildren`, and forwards the workbench's `onDidChangeSelectionAndFocus`, `onDidCollapseItem`, `onDidExpandItem` and `onDidChangeVisibility` events to Mountain via `ForwardTreeViewEvent`; legacy `onDidChangeSelection`, `onDidCollapseElement` and `onDidExpandElement` names are subscribed too when present.
 * - `cel:tree-view:create` accepts either a single `{ viewId, extensionId }` or a batch `{ views: [...] }`; `cel:tree-view:dispose` clears `dataProvider`; `cel:tree-view:refresh` is owned by `Bridge.ts` (it calls `treeView.refresh()` directly) and is not re-handled here.
 * - `ApplyTreeViewUiState(GetServices, Channel, Payload)` applies `sky://tree-view/set-badge`, `set-message`, `set-title`, `restore-state`, `node-expanded` and `selection-changed` to the live workbench tree view; `RevealTreeViewItem` walks the loaded tree items and honours `select`, `focus` and `expand` options.
 *
 * ## Limits
 *
 * - Attaches only when `TreeViewByViewId(viewId)` returns a view; there is no retry when a view registers or mounts later.
 * - `ToTreeItem` keeps `icon` as a string field and passes through extra wire fields; it does not convert icons to `iconPath` or supply a URI.
 * - Failures in `ProvideChildren` are logged via `RenderDevLog` and return `[]`; event-forwarding errors are swallowed.
 * - Tree drag/drop reverse requests are sent by `Bridge.ts` (`tree.handleDrag`/`tree.handleDrop`/`tree.releaseDragOperation`), which Cocoon maps to `ExtHostTreeViews`; `Bridge.ts` also retains each drop `asFile()` entry per `requestId` and answers `sky://tree-view/resolveDropFileData` for the `$resolveDropFileData` file-byte path. This module only attaches the data provider and forwards selection/expand/collapse/visibility events.
 */

import Channel from "@codeeditorland/wind/Target/IPC/Channel.js";

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import { Relay } from "./Relay.js";

/** Minimal tree-view descriptor surface resolved from the workbench services. */
export interface CelTreeViewDescriptor {

	/** Data provider attached to the tree view; the workbench renders only when set. */
	dataProvider:
		| undefined
		| {
				getChildren(element?: {
					handle?: string;
				}): Promise<unknown[] | undefined>;

				isTreeEmpty?: boolean;
		  };

	/** Optional view title. */
	title?: string;

	/** Optional view description. */
	description?: string | undefined;

	/** Optional empty-state message. */
	message?: unknown;

	/** Optional view badge. */
	badge?: { value: number; tooltip?: string } | undefined;

	/** Workbench tree root; its `children` hold the loaded root items. */
	root?: { children?: unknown[] };

	/** Underlying Monaco tree widget, used to collapse an item. */
	tree?: {
		collapse?(item: unknown, recursive?: boolean): unknown;
	};

	/** Expands one or more loaded items. */
	expand?(items: unknown | unknown[]): Promise<unknown> | unknown;

	/** Scrolls the tree to a loaded item. */
	reveal?(item: unknown): Promise<unknown> | unknown;

	/** Selects loaded items. */
	setSelection?(items: unknown[]): void;

	/** Focuses a loaded item. */
	setFocus?(item?: unknown): void;

	/** Returns the current selection. */
	getSelection?(): unknown[];

	/** Drag/drop controller attached by the extension registration. */
	dragAndDropController?: unknown;

	/** Requests a refresh of the tree data. */
	refresh?(
		treeItems?: readonly unknown[],

		checkboxesChanged?: readonly unknown[],
	): Promise<void>;
}

/** Workbench services subset used by the tree-view bridge. */
interface CelServices {

	/** Looks up the live tree view for `viewId`, or returns `null`. */
	TreeViewByViewId?: (viewId: string) => CelTreeViewDescriptor | null;

	[key: string]: unknown;
}

/** Normalise a wire badge into the workbench's `{ value, tooltip }` shape. */
export const NormalizeTreeViewBadge = (
	Raw: unknown,
): { value: number; tooltip?: string } | undefined => {

	if (Raw === null || Raw === undefined) return undefined;

	if (typeof Raw === "number")

		return Number.isFinite(Raw) ? { value: Raw } : undefined;

	if (typeof Raw === "string") {
		const Numeric = Number(Raw);

		return Raw.trim() !== "" && Number.isFinite(Numeric)

			? { value: Numeric }

			: undefined;
	}

	if (typeof Raw === "object") {
		const Wire = Raw as { value?: unknown; tooltip?: unknown };

		const Value = Number(Wire.value ?? 0);

		if (!Number.isFinite(Value)) return undefined;

		return typeof Wire.tooltip === "string"
			? { tooltip: Wire.tooltip, value: Value }

			: { value: Value };
	}

	return undefined;
};

/** Normalise a wire tree message (string, null or MarkdownString-like) to text. */
export const NormalizeTreeViewMessage = (Raw: unknown): string | undefined => {

	if (Raw === null || Raw === undefined) return undefined;

	if (typeof Raw === "string") return Raw;

	if (typeof Raw === "object") {
		const Value = (Raw as { value?: unknown }).value;

		if (typeof Value === "string") return Value;
	}

	return undefined;
};

/** Normalise selected items or handles into a list of tree item handles. */
export const TreeItemHandles = (Raw: unknown): string[] => {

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

/**
 * Find a loaded workbench tree item by its handle.
 *
 * Walks the items the workbench has already loaded (root children plus each
 * item's `children` array the data provider wrapper attaches). Unloaded
 * children are not fetched; reveal/selection of an unloaded item is a no-op.
 */
export const FindTreeItemByHandle = (
	TreeView: CelTreeViewDescriptor,

	Handle: string,
): any => {

	if (!Handle) return undefined;

	const Seen = new Set<unknown>();

	const Stack: Array<{ Item: any; Depth: number }> = [];

	const RootChildren = TreeView.root?.children;

	if (Array.isArray(RootChildren)) {
		for (const Child of RootChildren) Stack.push({ Depth: 0, Item: Child });
	}

	while (Stack.length > 0) {
		const { Item, Depth } = Stack.pop()!;

		if (!Item || typeof Item !== "object" || Seen.has(Item)) continue;

		Seen.add(Item);

		if (String((Item as { handle?: unknown }).handle ?? "") === Handle) {
			return Item;
		}

		if (Depth < 32 && Array.isArray((Item as { children?: unknown }).children)) {
			for (const Child of (Item as { children: unknown[] }).children) {
				Stack.push({ Depth: Depth + 1, Item: Child });
			}
		}
	}

	return undefined;
};

/** Expand or collapse a loaded tree item, returning whether it was found. */
export const ApplyTreeViewExpanded = (
	TreeView: CelTreeViewDescriptor,

	Handle: string,

	Expanded: boolean,
): boolean => {

	const Item = FindTreeItemByHandle(TreeView, Handle);

	if (!Item) return false;

	try {
		if (Expanded) {
			const Result = TreeView.expand?.([Item]);

			if (Result && typeof (Result as Promise<unknown>).catch === "function") {
				(Result as Promise<unknown>).catch(() => {});
			}
		} else if (typeof TreeView.tree?.collapse === "function") {
			TreeView.tree?.collapse?.(Item, false);
		}

		return true;
	} catch {
		return false;
	}
};

/** Select the loaded items matching `Handles`, returning whether any matched. */
export const SetTreeViewSelection = (
	TreeView: CelTreeViewDescriptor,

	Handles: readonly string[],
): boolean => {

	const Items = Handles.map((Handle) =>
		FindTreeItemByHandle(TreeView, Handle),
	).filter((Item) => Item !== undefined);

	if (Items.length === 0 || typeof TreeView.setSelection !== "function") {
		return false;
	}

	try {
		TreeView.setSelection(Items);

		return true;
	} catch {
		return false;
	}
};

/** Reveal a loaded item, expanding ancestors and honouring select/focus/expand. */
export const RevealTreeViewItem = (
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

			if (Result && typeof (Result as Promise<unknown>).catch === "function") {
				(Result as Promise<unknown>).catch(() => {});
			}
		} catch {
			/* swallow - one failed expansion must not abort reveal */
		}
	};

	for (const Parent of Parents) Expand([Parent]);

	try {
		const Result = TreeView.reveal?.(Item);

		if (Result && typeof (Result as Promise<unknown>).catch === "function") {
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

/**
 * Apply one Mountain-emitted tree-view UI-state channel to the live workbench
 * tree view. Returns `false` when the view is not resolvable or the channel is
 * not a tree-view UI-state channel.
 */
export const ApplyTreeViewUiState = (
	GetServices: () => any,

	Channel: string,

	Payload: any,
): boolean => {

	const ViewID = String(Payload?.viewId ?? Payload?.ViewID ?? "");

	if (!ViewID) return false;

	let TreeView: CelTreeViewDescriptor | null | undefined;

	try {
		TreeView = GetServices?.()?.TreeViewByViewId?.(ViewID);
	} catch {
		return false;
	}

	if (!TreeView) return false;

	switch (Channel) {
		case SkyEvent.TreeViewSetBadge: {
			try {
				TreeView.badge = NormalizeTreeViewBadge(Payload?.badge);

				return true;
			} catch {
				return false;
			}
		}

		case SkyEvent.TreeViewSetMessage: {
			try {
				TreeView.message = NormalizeTreeViewMessage(Payload?.message);

				return true;
			} catch {
				return false;
			}
		}

		case SkyEvent.TreeViewSetTitle: {
			try {
				if (Object.prototype.hasOwnProperty.call(Payload ?? {}, "title")) {
					TreeView.title =
						typeof Payload?.title === "string"
							? Payload.title
							: "";
				}

				if (
					Object.prototype.hasOwnProperty.call(
						Payload ?? {},

						"description",
					)
				) {
					TreeView.description =
						typeof Payload?.description === "string"
							? Payload.description
							: undefined;
				}

				return true;
			} catch {
				return false;
			}
		}

		case SkyEvent.TreeViewRestoreState: {
			const State = (Payload?.state ?? Payload?.State ?? {}) as Record<
				string,

				unknown
			>;

			try {
				if (typeof State["Title"] === "string")

					TreeView.title = State["Title"];

				if (typeof State["Description"] === "string")

					TreeView.description = State["Description"];

				if (Object.prototype.hasOwnProperty.call(State, "Message")) {
					TreeView.message = NormalizeTreeViewMessage(
						State["Message"],
					);
				}

				return true;
			} catch {
				return false;
			}
		}

		case SkyEvent.TreeViewNodeExpanded: {
			const Handle = String(
				Payload?.elementHandle ?? Payload?.handle ?? "",
			);

			return ApplyTreeViewExpanded(
				TreeView,

				Handle,

				Payload?.expanded === true,
			);
		}

		case SkyEvent.TreeViewSelectionChanged: {
			const Handles = TreeItemHandles(
				Payload?.selectedHandles ?? Payload?.selection ?? [],
			);

			return SetTreeViewSelection(TreeView, Handles);
		}

		default:
			return false;
	}
};

/** Installs the tree-view bridge listeners. */
export default async (Dependencies: {
	GetServices: () => CelServices | null;

	Invoke: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
}): Promise<void> => {

	const { GetServices, Invoke } = Dependencies;

	// Map Cocoon's `{handle, label: string, isCollapsed, icon: string}` wire shape (from `RequestRoutingHandler.$provideTreeChildren`) into the workbench's `ITreeItem` shape. The fields the tree renderer reads are `handle`, `collapsibleState`, and `label: { label: string }`; `icon` stays exposed as a string for side-panel observers.
	/** Converts one Cocoon tree item wire record into a workbench `ITreeItem`. */
	const ToTreeItem = (
		Raw: unknown,

		Fallback: { ViewID: string; ParentHandle: string; Index: number },
	) => {
		const Wire = (Raw ?? {}) as Record<string, unknown>;

		const Handle =
			typeof Wire["handle"] === "string" && Wire["handle"].length > 0
				? Wire["handle"]
				: `${Fallback.ViewID}/${Fallback.ParentHandle || "root"}/${Fallback.Index}`;

		const Label =
			typeof Wire["label"] === "string"
				? { label: Wire["label"] }

				: (Wire["label"] as { label?: string } | undefined)?.label
					? (Wire["label"] as { label: string })

					: { label: "" };

		const CollapsibleState =
			Wire["isCollapsed"] === true
				? 1
				: typeof Wire["collapsibleState"] === "number"
					? Wire["collapsibleState"]
					: 0;

		// Pass through the full set of fields Cocoon's wire DTO
		// carries. Any field the workbench tree renderer doesn't
		// read is ignored silently; keeping them lets side-panel
		// mirrors (diagnostic inspectors, test harnesses) see the
		// same content the built-in tree does.
		const Description =
			typeof Wire["description"] === "string"
				? Wire["description"]
				: undefined;

		const Tooltip =
			typeof Wire["tooltip"] === "string" ? Wire["tooltip"] : undefined;

		const ContextValue =
			typeof Wire["contextValue"] === "string"
				? Wire["contextValue"]
				: undefined;

		return {
			accessibilityInformation: Wire["accessibilityInformation"],

			collapsibleState: CollapsibleState,

			command: Wire["command"],

			contextValue: ContextValue,

			description: Description,

			handle: Handle,

			icon:
				typeof Wire["icon"] === "string" && Wire["icon"].length > 0
					? Wire["icon"]
					: undefined,

			label: Label,

			resourceUri: Wire["resourceUri"],

			tooltip: Tooltip,
		};
	};

	/** Fetches and converts the children of `Element` for `ViewID`, emitting `cel:tree-view:items`. */
	const ProvideChildren = async (
		ViewID: string,

		Element?: { handle?: string },
	): Promise<unknown[]> => {
		try {
			const Response = (await Invoke("MountainIPCInvoke", {
				method: Channel.TreeGetChildren,
				params: [
					{
						treeItemHandle: Element?.handle ?? "",
						viewId: ViewID,
					},
				],
			})) as { items?: unknown[] };

			const RawItems = Array.isArray(Response?.items)

				? Response.items
				: [];

			const ParentHandle = Element?.handle ?? "";

			// Per-item try/catch so a single malformed tree node
			// (extension-side serialisation glitch, missing
			// `label`/`handle`) doesn't drop the entire panel
			// children list. Stock VS Code's renderer skips bad
			// items rather than failing the parent.
			const Items: unknown[] = [];

			for (let Index = 0; Index < RawItems.length; Index += 1) {
				try {
					Items.push(
						ToTreeItem(RawItems[Index], {
							Index,
							ParentHandle,
							ViewID,
						}),
					);
				} catch {
					/* skip the bad item; the rest of the children
					 * are still valid */
				}
			}

			// Dual-emit: DOM CustomEvent for Sky-side observers
			// (same shape as the workbench tree renderer sees so
			// mirror panels don't need a second conversion).
			Relay("cel:tree-view:items", {
				items: Items,
				parent: ParentHandle,
				viewId: ViewID,
			});

			return Items;
		} catch (Error) {
			Invoke("RenderDevLog", {
				Message: `[TreeView] bridge-error view=${ViewID} err=${String(Error)}`,
				Tag: "tree-view",
				message: `[TreeView] bridge-error view=${ViewID} err=${String(Error)}`,
				tag: "tree-view",
			}).catch(() => {});

			return [];
		}
	};

	// `cel:tree-view:create` attaches a data provider only when the view is
	// already resolvable; there is no pending-attach retry for views whose
	// extension activates later.
	/** Attaches the data provider and Mountain event forwarders to a resolved tree view. */
	const AttachToDescriptor = (
		ViewID: string,

		TreeView: CelTreeViewDescriptor,
	): void => {
		if (TreeView.dataProvider) {
			// Already wired (e.g. by a prior register for the same id
			// during a reload). Keep the existing provider to respect
			// any extension that registered their own.
			return;
		}

		TreeView.dataProvider = {
			async getChildren(Element?: { handle?: string }) {
				return (await ProvideChildren(ViewID, Element)) as any[];
			},
		};

		// The workbench's `AbstractTreeView` (see
		// `vs/workbench/browser/parts/views/treeView.js`) exposes
		// `onDidExpandItem`, `onDidCollapseItem`,
		// `onDidChangeSelectionAndFocus` and `onDidChangeVisibility`.
		// Older names (`onDidExpandElement`, ...) are still subscribed as
		// a fallback so a workbench revision with the legacy surface keeps
		// forwarding.
		const Subscribe = (
			Name: string,

			Handler: (Event: any) => void,
		): void => {
			const SubscribeFn = (TreeView as any)[Name];

			if (typeof SubscribeFn !== "function") return;

			try {
				SubscribeFn.call(TreeView, Handler);
			} catch {
				/* swallow - one unsupported event must not abort attach */
			}
		};

		const ForwardSelection = (Event: any): void => {
			const Handles = TreeItemHandles(
				Event?.selection ?? Event?.selectedHandles ?? [],
			);

			ForwardTreeViewEvent(Channel.TreeSelectionChanged, ViewID, {
				focus: Event?.focus?.handle,
				selectedHandles: Handles,
				selection: Handles,
			});
		};

		Subscribe("onDidChangeSelectionAndFocus", ForwardSelection);

		Subscribe("onDidChangeSelection", ForwardSelection);

		const ForwardExpanded = (Expanded: boolean) => (Event: any): void => {
			const Handle =
				Event?.handle ??
				Event?.elementHandle ??
				Event?.element?.handle ??
				Event?.element;

			ForwardTreeViewEvent(
				Expanded
					? Channel.TreeExpandElement
					: Channel.TreeCollapseElement,

				ViewID,

				{
					elementHandle:
						typeof Handle === "string" ? Handle : undefined,

					expanded: Expanded,
				},
			);
		};

		Subscribe("onDidExpandItem", ForwardExpanded(true));

		Subscribe("onDidExpandElement", ForwardExpanded(true));

		Subscribe("onDidCollapseItem", ForwardExpanded(false));

		Subscribe("onDidCollapseElement", ForwardExpanded(false));

		Subscribe("onDidChangeVisibility", (Event: any) => {
			ForwardTreeViewEvent(Channel.TreeVisibilityChanged, ViewID, {
				visible:
					typeof Event === "boolean"
						? Event
						: Boolean(Event?.visible),
			});
		});
	};

	/** Resolves the tree view for `ViewID` and attaches to it when present. */
	const AttachDataProvider = (ViewID: string): void => {
		const GetTreeView = GetServices()?.TreeViewByViewId;

		const TreeView =
			typeof GetTreeView === "function" ? GetTreeView(ViewID) : null;

		if (TreeView) {
			AttachToDescriptor(ViewID, TreeView);
		}
	};

	/** Attaches the provider for a single `cel:tree-view:create` entry. */
	const HandleTreeViewCreate = (Entry: {
		viewId?: string;

		extensionId?: string;
	}): void => {
		const ViewID = Entry?.viewId ?? "";

		if (!ViewID) return;

		// No eager `ProvideChildren` here: the workbench pulls children
		// through the attached dataProvider when the pane actually
		// renders, so priming every registration would issue one
		// `tree:getChildren` IPC round-trip per view at boot for panes
		// that may never become visible.
		AttachDataProvider(ViewID);
	};

	document.addEventListener("cel:tree-view:create", (Event: Event) => {
		const Detail = (Event as CustomEvent).detail as
			| {
					viewId?: string;

					extensionId?: string;

					views?: Array<{
						viewId?: string;

						extensionId?: string;
					}>;
			  }

			| undefined;

		// Mountain may deliver a single tree-view registration or a
		// batch (`{ views: [...] }`) collected within a 16ms flush
		// window during extension boot. The batch shape avoids
		// emitting one Tauri event per registration, which used to
		// flood the WKWebView IPC channel with 30+ events at boot.
		if (Array.isArray(Detail?.views)) {
			for (const Entry of Detail.views) HandleTreeViewCreate(Entry);
		} else {
			HandleTreeViewCreate(Detail ?? {});
		}
	});

	// `cel:tree-view:reveal` - `Bridge.ts` already opens/focuses the view
	// for `sky://tree-view/reveal`; this listener scrolls to the requested
	// item once the view exists. `Bridge.ts` also registers the Tauri
	// channel, so this DOM path is the reveal-item half only.
	document.addEventListener("cel:tree-view:reveal", (Event: Event) => {
		const Detail = (Event as CustomEvent).detail as
			| {
					viewId?: string;

					handle?: string;

					itemHandle?: string;

					elementHandle?: string;

					element?: unknown;

					options?: unknown;
			  }

			| undefined;

		const ViewID = Detail?.viewId ?? "";

		if (!ViewID) return;

		const RawHandle =
			Detail?.itemHandle ??
			Detail?.handle ??
			Detail?.elementHandle ??
			(Detail?.element as { handle?: unknown } | undefined)?.handle ??
			(typeof Detail?.element === "string" ? Detail.element : "");

		const Handle = String(RawHandle ?? "");

		if (!Handle) return;

		try {
			const TreeView = GetServices()?.TreeViewByViewId?.(ViewID);

			if (TreeView) {
				RevealTreeViewItem(TreeView, Handle, Detail?.options);
			}
		} catch {
			/* swallow - view may be mid-dispose */
		}
	});

	// Tree view interaction events: selection, collapse, expand, visibility.
	// When the VS Code workbench fires these, forward to Mountain so Cocoon
	// can fire the corresponding TreeView.onDid* events to extensions.
	/** Forwards a workbench tree-view interaction event to Mountain over `MountainIPCInvoke`. */
	const ForwardTreeViewEvent = (
		channel: string,

		viewId: string,

		extra?: Record<string, unknown>,
	) => {
		void Invoke("MountainIPCInvoke", {
			method: channel,
			params: [{ viewId, ...extra }],
		}).catch(() => {});
	};

	// `cel:tree-view:dispose` - extension disposed its tree data
	// provider. Clear the native pane's dataProvider so the workbench
	// falls back to the empty-state message. The pane stays registered
	// (ViewsRegistry keeps it) - dispose only detaches the provider.
	document.addEventListener("cel:tree-view:dispose", (Event: Event) => {
		const Detail = (Event as CustomEvent).detail as
			{ viewId?: string; handle?: string | number } | undefined;

		const ViewID = Detail?.viewId ?? "";

		if (!ViewID) return;

		// Defensive: setter may throw if the workbench already
		// torn down the view in a parallel disposal race.
		try {
			const TreeView = GetServices()?.TreeViewByViewId?.(ViewID);

			if (TreeView && TreeView.dataProvider !== undefined) {
				TreeView.dataProvider = undefined;
			}
		} catch {
			/* view already disposed - nothing to clear */
		}
	});
};
