/**
 * # Sky/Source/Function/Sky/Bridge/InstallTreeView.ts: two-way bridge between workbench tree views and Mountain's `tree:getChildren` IPC.
 *
 * @module Bridge/InstallTreeView
 *
 * ## Contract
 *
 * - Default export `(Dependencies) -> Promise<void>` listens for `cel:tree-view:create`, `cel:tree-view:refresh` and `cel:tree-view:dispose` DOM events and attaches or clears `treeView.dataProvider` on `__CEL_SERVICES__.TreeViewByViewId(viewId)`.
 * - `ProvideChildren(ViewID, Element?)` invokes `MountainIPCInvoke` with `Channel.TreeGetChildren` and `{ treeViewHandle, viewId }`, converts each raw item with `ToTreeItem`, skips malformed items individually, emits `cel:tree-view:items` through `Relay`, and returns the items.
 * - `AttachToDescriptor` keeps an existing `dataProvider`, otherwise assigns one whose `getChildren` calls `ProvideChildren`, and forwards `onDidChangeSelection`, `onDidCollapseElement`, `onDidExpandElement` and `onDidChangeVisibility` to Mountain via `ForwardTreeViewEvent` when those methods exist.
 * - `cel:tree-view:create` accepts either a single `{ viewId, extensionId }` or a batch `{ views: [...] }`; `cel:tree-view:refresh` calls `treeView.refresh()` when available; `cel:tree-view:dispose` clears `dataProvider`.
 *
 * ## Limits
 *
 * - Attaches only when `TreeViewByViewId(viewId)` returns a view; there is no retry when a view registers or mounts later.
 * - `ToTreeItem` keeps `icon` as a string field and passes through extra wire fields; it does not convert icons to `iconPath` or supply a URI.
 * - Failures in `ProvideChildren` are logged via `RenderDevLog` and return `[]`; event-forwarding errors are swallowed.
 */

import Channel from "@codeeditorland/wind/Target/IPC/Channel.js";

import { Relay } from "./Relay.js";

/** Minimal tree-view descriptor surface resolved from the workbench services. */
interface CelTreeView {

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
	message?: string | undefined;

	/** Requests a refresh of the tree data. */
	refresh?(
		treeItems?: readonly unknown[],

		checkboxesChanged?: readonly unknown[],
	): Promise<void>;
}

/** Workbench services subset used by the tree-view bridge. */
interface CelServices {

	/** Looks up the live tree view for `viewId`, or returns `null`. */
	TreeViewByViewId?: (viewId: string) => CelTreeView | null;

	[key: string]: unknown;
}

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

		TreeView: NonNullable<
			ReturnType<NonNullable<CelServices["TreeViewByViewId"]>>
		>,
	): void => {
		if (TreeView.dataProvider) {
			// Already wired (e.g. by a prior register for the same id
			// during a reload). Keep the existing provider to respect
			// any extension that registered their own.
			return;
		}

		TreeView.dataProvider = {
			async getChildren(Element?: { handle?: string }) {
				const Items = await ProvideChildren(ViewID, Element);

				return Items as any[];
			},
		};

		// Subscribe directly to the workbench's ITreeView onDid* events so
		// Mountain receives selection/collapse/expand/visibility changes.
		// Direct subscription here is the canonical path. Checks are
		// defensive: some TreeView implementations may omit optional
		// event properties.
		if (typeof (TreeView as any).onDidChangeSelection === "function") {
			(TreeView as any).onDidChangeSelection((E: any) => {
				ForwardTreeViewEvent(Channel.TreeSelectionChanged, ViewID, {
					selection: E?.selection ?? [],
				});
			});
		}

		if (typeof (TreeView as any).onDidCollapseElement === "function") {
			(TreeView as any).onDidCollapseElement((E: any) => {
				ForwardTreeViewEvent(Channel.TreeCollapseElement, ViewID, {
					element: E?.element,
				});
			});
		}

		if (typeof (TreeView as any).onDidExpandElement === "function") {
			(TreeView as any).onDidExpandElement((E: any) => {
				ForwardTreeViewEvent(Channel.TreeExpandElement, ViewID, {
					element: E?.element,
				});
			});
		}

		if (typeof (TreeView as any).onDidChangeVisibility === "function") {
			(TreeView as any).onDidChangeVisibility((E: any) => {
				ForwardTreeViewEvent(Channel.TreeVisibilityChanged, ViewID, {
					visible: E?.visible ?? false,
				});
			});
		}
	};

	/** Resolves the tree view for `ViewID` and attaches to it when present. */
	const AttachDataProvider = (ViewID: string): void => {
		const Services = GetServices();

		const GetTreeView = Services?.TreeViewByViewId;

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

	// `cel:tree-view:refresh` - extension called `treeView.refresh()` or
	// fired `onDidChangeTreeData`. Workbench re-queries `getChildren`
	// via the provider we attached above when we call `treeView.refresh()`.
	document.addEventListener("cel:tree-view:refresh", (Event: Event) => {
		const Detail = (Event as CustomEvent).detail as
			{ viewId?: string } | undefined;

		const ViewID = Detail?.viewId ?? "";

		if (!ViewID) return;

		// Defensive: `Services?.TreeViewByViewId?.()` itself could
		// throw (Registry lookup with a freshly disposed view), and
		// `TreeView.refresh()` may synchronously throw before
		// returning a Promise (older xterm/tree shims). Wrap so a
		// single failure doesn't crash the listener loop.
		try {
			const Services = GetServices();

			const TreeView = Services?.TreeViewByViewId?.(ViewID);

			if (TreeView?.refresh) {
				const RefreshResult = TreeView.refresh();

				if (
					RefreshResult &&
					typeof RefreshResult.catch === "function"
				) {
					RefreshResult.catch(() => {});
				}
			}
		} catch {
			/* swallow - already-disposed view / DI lookup race */
		}

		// `TreeView.refresh()` re-queries the attached dataProvider's
		// `getChildren`, which already re-emits `cel:tree-view:items`
		// for Sky-side observers - no separate `ProvideChildren` call
		// is needed (it would double every `tree:getChildren` IPC).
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
			const Services = GetServices();

			const TreeView = Services?.TreeViewByViewId?.(ViewID);

			if (TreeView && TreeView.dataProvider !== undefined) {
				TreeView.dataProvider = undefined;
			}
		} catch {
			/* view already disposed - nothing to clear */
		}
	});
};
