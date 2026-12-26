/**
 * # Sky/Source/Function/Sky/Bridge/InstallTreeView/Function/InstallTreeView.ts: installs the tree-view bridge listeners.
 *
 * @module Bridge/InstallTreeView/Function/InstallTreeView
 */

import Channel from "@codeeditorland/wind/Target/IPC/Channel.js";

import Relay from "../../Relay/Function/Relay.js";

import type CelTreeViewDescriptor from "../Interface/CelTreeViewDescriptor.js";

import type CelServices from "../Type/CelServices.js";

import RevealTreeViewItem from "./RevealTreeViewItem.js";

import TreeItemHandles from "./TreeItemHandles.js";

/** Installs the tree-view bridge listeners. */
export default async (Dependencies: {
	GetServices: () => CelServices | null;

	Invoke: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
}): Promise<void> => {

	const { GetServices, Invoke } = Dependencies;

	// Map Cocoon's `{handle, label: string, isCollapsed, icon: string, iconDark?: string}` wire shape (from `RequestRoutingHandler.$provideTreeChildren`) into the workbench's `ITreeItem` shape. The fields the tree renderer reads are `handle`, `collapsibleState`, `label: { label: string }`, `icon` (light URI components), `iconDark` (dark URI components) and `themeIcon`; the raw icon strings stay exposed as `iconName`/`iconDarkName` for side-panel observers. The workbench's `treeView.js` selects `node.icon` for light themes and `node.iconDark` for dark themes and runs the selected half through `URI.revive`, so both halves are single URI component objects (never a `{ light, dark }` pair) and each falls back to the other half when the extension supplied only one icon.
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

		// Tooltips may be plain strings or `MarkdownString`-like `{ value, ... }`
		// objects; pass a valid object through so markdown tooltips render.
		const Tooltip =
			typeof Wire["tooltip"] === "string"
				? Wire["tooltip"]
				: Wire["tooltip"] &&
					  typeof Wire["tooltip"] === "object" &&
					  typeof (Wire["tooltip"] as { value?: unknown }).value ===
							"string"
					? (Wire["tooltip"] as {
							value: string;

							isTrusted?: boolean;

							supportThemeIcons?: boolean;
						})

					: undefined;

		const ContextValue =
			typeof Wire["contextValue"] === "string"
				? Wire["contextValue"]
				: undefined;

		// Ext-host `TreeItem` sends `checkbox: { isChecked, tooltip,
		// accessibilityInformation }`; the workbench `ITreeItem` renderer reads
		// the same `checkbox` field, so pass a well-formed value through and
		// ignore malformed shapes.
		const CheckboxRaw = Wire["checkbox"] ?? Wire["checkboxState"];

		const Checkbox =
			CheckboxRaw &&
			typeof CheckboxRaw === "object" &&
			!Array.isArray(CheckboxRaw)

				? (() => {
						const Raw = CheckboxRaw as {
							isChecked?: unknown;

							state?: unknown;

							checked?: unknown;
						};

						return {
							...(CheckboxRaw as Record<string, unknown>),
							isChecked:
								typeof Raw.isChecked === "boolean"
									? Raw.isChecked
									: Raw.state === 1 ||
										Raw.state === "Checked" ||
										Raw.state === true ||
										Raw.checked === true,
						};
					})()

				: undefined;

		const IconName =
			typeof Wire["icon"] === "string" && Wire["icon"].length > 0
				? Wire["icon"]
				: undefined;

		const IconDarkName =
			typeof Wire["iconDark"] === "string" && Wire["iconDark"].length > 0
				? Wire["iconDark"]
				: undefined;

		/** Resolves one raw icon string to URI components or a theme icon id. */
		const ResolveIcon = (
			Name: string | undefined,
		): { Components?: unknown; ThemeID?: string } => {
			if (Name === undefined) return {};

			if (
				/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(Name) ||
				Name.startsWith("/") ||
				/^[a-zA-Z]:[\\/]/.test(Name)
			) {
				try {
					const URI =
						(GetServices() as any)?.URI ??
						(globalThis as any).__CEL_SERVICES__?.URI;

					const Resolved = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(Name)

						? URI?.parse?.(Name)

						: URI?.file?.(Name);

					const Components =
						typeof Resolved?.toJSON === "function"
							? Resolved.toJSON()

							: undefined;

					return { Components };
				} catch {
					/* leave the icon unset when URI is unavailable */

					return {};
				}
			}

			return { ThemeID: Name.replace(/^\$\(|\)$/g, "") };
		};

		const LightIcon = ResolveIcon(IconName);

		const DarkIcon = ResolveIcon(IconDarkName);

		// `treeView.js` reads `node.icon` on light themes and `node.iconDark`
		// on dark themes, then `URI.revive`s that one value. Upstream extHost
		// therefore sends the light URI in `icon` and `iconDark: dark || light`;
		// mirror that so a single icon renders in both themes and a pair never
		// reaches `URI.revive` as `{ light, dark }`.
		const LightComponents: unknown =
			LightIcon.Components ?? DarkIcon.Components;

		const DarkComponents: unknown =
			DarkIcon.Components ?? LightIcon.Components;

		const ThemeIconID = LightIcon.ThemeID ?? DarkIcon.ThemeID;

		// A colored `ThemeIcon` arrives as `themeIcon: { id, color: { id } }`;
		// keep the color so the workbench can tint the codicon (it reads
		// `node.themeIcon.color.id` from the workbench color theme).
		const WireThemeIcon = Wire["themeIcon"] as
			{ color?: { id?: unknown } } | undefined;

		const ThemeColorID = WireThemeIcon?.color?.id;

		const ThemeIcon =
			ThemeIconID !== undefined
				? {
						id: ThemeIconID,

						...(typeof ThemeColorID === "string"
							? { color: { id: ThemeColorID } }
							: {}),
					}

				: undefined;

		return {
			accessibilityInformation: Wire["accessibilityInformation"],

			checkbox: Checkbox,

			collapsibleState: CollapsibleState,

			command: Wire["command"],

			contextValue: ContextValue,

			description: Description,

			handle: Handle,

			icon: LightComponents,

			iconDark: DarkComponents,

			iconDarkName: IconDarkName,

			iconName: IconName,

			label: Label,

			resourceUri: Wire["resourceUri"],

			themeIcon: ThemeIcon,

			tooltip: Tooltip,
		};
	};

	/** Fetches and converts the children of `Element` for `ViewID`, emitting `cel:tree-view:items`. */
	const ProvideChildren = async (
		ViewID: string,

		Element?: { handle?: string },
	): Promise<unknown[] | undefined> => {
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

			return undefined;
		}
	};

	// `cel:tree-view:create` may arrive before the workbench has created the
	// tree pane (`ViewsRegistry.getView(id)?.treeView` is still null). Queue
	// such view ids and attach once the view is resolvable.
	const PendingAttach = new Set<string>();

	let PendingTimer: ReturnType<typeof setTimeout> | undefined;

	let PendingAttempts = 0;

	let ViewEventsAttached = false;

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
				return (await ProvideChildren(ViewID, Element)) as any;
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

		const ForwardExpanded =
			(Expanded: boolean) =>
			(Event: any): void => {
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

		// Workbench checkbox toggles: `onDidChangeCheckboxState` emits the
		// toggled `ITreeItem`s (or `[handle, state]` pairs); normalize both to
		// the Mountain `tree:checkboxChanged` update list.
		Subscribe("onDidChangeCheckboxState", (Event: any) => {
			const Items = Array.isArray(Event)

				? Event
				: Array.isArray(Event?.items)

					? Event.items
					: [];

			const Updates: Array<{
				newState: boolean;

				treeItemHandle: string;
			}> = [];

			for (const Item of Items) {
				if (Array.isArray(Item)) {
					const Handle = String(Item[0]?.handle ?? Item[0] ?? "");

					if (Handle) {
						Updates.push({
							newState:
								typeof Item[1] === "boolean"
									? Item[1]
									: Item[1] === 1 || Item[1] === "Checked",

							treeItemHandle: Handle,
						});
					}

					continue;
				}

				const Handle = String(
					Item?.handle ??
						Item?.treeItemHandle ??
						Item?.elementHandle ??
						"",
				);

				if (!Handle) continue;

				Updates.push({
					newState:
						typeof Item?.newState === "boolean"
							? Item.newState
							: typeof Item?.checkbox?.isChecked === "boolean"
								? Item.checkbox.isChecked
								: Boolean(Item?.isChecked),
					treeItemHandle: Handle,
				});
			}

			if (Updates.length > 0) {
				ForwardTreeViewEvent("tree:checkboxChanged", ViewID, {
					updates: Updates,
				});
			}
		});

		// Resolve-capability probe: one `tree:hasResolve` round-trip per attach;
		// the answer is cached on the descriptor for Sky-side observers.
		void Invoke("MountainIPCInvoke", {
			method: "tree:hasResolve",
			params: [{ viewId: ViewID }],
		})
			.then((Answer) => {
				if (typeof Answer === "boolean") {
					TreeView.hasResolve = Answer;
				} else if (
					Answer &&
					typeof Answer === "object" &&
					typeof (Answer as { hasResolve?: unknown }).hasResolve ===
						"boolean"
				) {
					TreeView.hasResolve = (
						Answer as { hasResolve: boolean }
					).hasResolve;
				}
			})
			.catch(() => {});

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
	const AttachDataProvider = (ViewID: string): boolean => {
		const GetTreeView = GetServices()?.TreeViewByViewId;

		const TreeView =
			typeof GetTreeView === "function" ? GetTreeView(ViewID) : null;

		if (TreeView) {
			AttachToDescriptor(ViewID, TreeView);

			return true;
		}

		return false;
	};

	/** Subscribes to workbench view-visibility changes once the service is exposed. */
	const EnsureViewEvents = (): void => {
		if (ViewEventsAttached) return;

		const Services = GetServices() as any;

		const Views = Services?.Views ?? Services?.ViewsService;

		if (typeof Views?.onDidChangeViewVisibility !== "function") return;

		ViewEventsAttached = true;

		try {
			Views.onDidChangeViewVisibility(() => RetryPendingAttachments());
		} catch {
			ViewEventsAttached = false;
		}
	};

	/** Retries every pending attach, rescheduling while views stay unresolved. */
	const RetryPendingAttachments = (): void => {
		if (PendingAttach.size === 0) return;

		EnsureViewEvents();

		for (const ViewID of Array.from(PendingAttach)) {
			if (AttachDataProvider(ViewID)) PendingAttach.delete(ViewID);
		}

		if (PendingAttach.size === 0) {
			PendingAttempts = 0;

			return;
		}

		if (PendingAttempts >= 40 || PendingTimer !== undefined) {
			return;
		}

		PendingAttempts += 1;

		PendingTimer = setTimeout(() => {
			PendingTimer = undefined;

			RetryPendingAttachments();
		}, 250);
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
		if (!AttachDataProvider(ViewID)) {
			PendingAttach.add(ViewID);

			PendingAttempts = 0;

			RetryPendingAttachments();
		}
	};

	if (typeof window !== "undefined" && window.addEventListener) {
		window.addEventListener("cel:services-ready", () => {
			EnsureViewEvents();

			RetryPendingAttachments();
		});
	}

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

		const Handle = String(
			Detail?.itemHandle ??
				Detail?.handle ??
				Detail?.elementHandle ??
				(Detail?.element as { handle?: unknown } | undefined)?.handle ??
				(typeof Detail?.element === "string" ? Detail.element : "") ??
				"",
		);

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

		PendingAttach.delete(ViewID);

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
