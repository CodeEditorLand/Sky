/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/Tabs/AttachTabEvents.ts: attaches tab/group snapshot forwarding once the editor-groups service exposes `onDidChangeActiveGroup`.
 *
 * @module Bridge/InstallEditorOperations/Function/Tabs/AttachTabEvents
 */

import { CreateDebounce, SystemClock } from "@codeeditorland/common/Target/Function/Clock.js";

import { SkyEditorOperationsAdapter } from "../../../../../../Generated/Bridge/SkyBridgeAdapters/EditorOperations.js";

import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";

import type EditorOperationsRuntime from "../../Type/EditorOperationsRuntime.js";

import DescribeTabInput from "../TabInput/DescribeTabInput.js";

// ---- onDidChangeTabs / onDidChangeTabGroups ----
// Tab-level events are produced by IEditorGroupsService when the user
// opens, closes, moves, or pins a tab. The workbench fires
// `onDidChangeActiveGroup` and `onDidAddGroup` / `onDidRemoveGroup` at
// group granularity; tab-level changes per group come through each
// group's own `onDidModelChange` event (the group model holds the
// ordered editor list = tabs).

/**
 * Attaches tab/group snapshot forwarding once
 * `IEditorGroupsService.onDidChangeActiveGroup` is exposed. Idempotent;
 * per-group listeners are guarded by `__celTabsHooked` so a retry does not
 * double-hook a group.
 */
export default (Runtime: EditorOperationsRuntime): void => {
	const { GetServices, Invoke } = Runtime.Dependencies;

	if (
		Runtime.TabsAttached ||
		SkyEditorOperationsAdapter.NativeExtensionHostOwns()
	)
		return;

	try {
		const EditorGroups = ReadCelService<any>(
			CelServiceKey.EditorGroups,
			GetServices(),
		);

		if (typeof EditorGroups?.onDidChangeActiveGroup !== "function")
			return;

		Runtime.TabsAttached = true;

		{
			// `FlushTabs` is bound to three group-level events plus every
			// per-group `onDidModelChange`. A single tab-click fires three to
			// four of these in close succession; without a snapshot dedupe
			// every click sends three identical `sky:editor:tabsChanged`
			// payloads to Mountain, which re-fans to Cocoon and re-runs every
			// extension's tab/diagnostic listener. Compare the serialised
			// snapshot to the last one we shipped and bail when they match.
			let LastTabsSerialized = "";

			/** Builds and sends the current tab-group snapshot if it differs from the last sent one. */
			const FlushTabsNow = () => {
				try {
					const Groups: any[] = EditorGroups.groups ?? [];

					const Snapshot = Groups.map((G, GroupIndex) => {
						const GroupID = G?.id ?? GroupIndex;

						const Tabs = (G?.editors ?? []).map(
							(E: any, TabIndex: number) => {
								let URI = "";

								try {
									URI =
										E?.resource?.toString?.() ??
										E?.editorInput?.resource?.toString?.() ??
										"";
								} catch {
									URI = "";
								}

								const EditorID =
									typeof E?.editorId === "string"
										? E.editorId
										: "";

								const TypeID =
									typeof E?.typeId === "string"
										? E.typeId
										: "";

								let IsActive = false;

								try {
									IsActive =
										typeof G?.isActive === "function"
											? !!G.isActive(E)
											: G?.activeEditor === E;
								} catch {
									IsActive = false;
								}

								let IsDirty = false;

								try {
									IsDirty =
										typeof E?.isDirty === "function"
											? !!E.isDirty()
											: false;
								} catch {
									IsDirty = false;
								}

								let IsPinned = false;

								try {
									IsPinned =
										typeof G?.isSticky === "function"
											? !!G.isSticky(TabIndex)
											: false;
								} catch {
									IsPinned = false;
								}

								let IsPreview = false;

								try {
									IsPreview =
										typeof G?.isPinned === "function"
											? !G.isPinned(TabIndex)
											: false;
								} catch {
									IsPreview = false;
								}

								let Label = "";

								try {
									Label =
										typeof E?.getName === "function"
											? E.getName()
											: (E?.name ?? "");
								} catch {
									Label = "";
								}

								return {
									id: `${GroupID}~${EditorID}-${TypeID}-${URI}`,
									input: DescribeTabInput(E, URI),
									isActive: IsActive,
									isDirty: IsDirty,
									isPinned: IsPinned,
									isPreview: IsPreview,
									label: Label,
									uri: URI,
								};
							},
						);

						return {
							id: GroupID,
							isActive:
								GroupID === EditorGroups.activeGroup?.id,
							tabs: Tabs,
							viewColumn:
								(typeof G?.index === "number"
									? G.index
									: GroupIndex) + 1,
						};
					});

					// Dedupe on the full snapshot so active-tab, dirty, pin,
					// preview, input-kind and view-column changes are not
					// swallowed; the SENT payload below is the untouched
					// snapshot.
					const Serialized = JSON.stringify(Snapshot);

					if (Serialized === LastTabsSerialized) return;

					LastTabsSerialized = Serialized;

					Invoke("MountainIPCInvoke", {
						method: "sky:editor:tabsChanged",
						params: [{ groups: Snapshot }],
					}).catch(() => {});
				} catch {
					/* swallow */
				}
			};

			// One click fires up to four of the wired events in close
			// succession - coalesce them into a single flush per frame;
			// the snapshot dedupe above stays as the second guard.
			/** Coalesces tab-change events into one `FlushTabsNow` call 16 ms later. */
			const TabsDebounce = CreateDebounce(
				SystemClock,

				FlushTabsNow,

				16,
			);

			const FlushTabs = (): void => {
				TabsDebounce.Trigger();
			};

			/** Converts an event subscription (IDisposable or cleanup function) into a disposer. */
			const AsDisposer = (Value: any): (() => void) | null => {
				if (typeof Value === "function") return Value;

				if (Value && typeof Value.dispose === "function") {
					return () => Value.dispose();
				}

				return null;
			};

			// The EditorGroups service lives for the page lifetime, but keep
			// its subscription disposables so they are not dropped.
			const ServiceDisposables: Array<() => void> = [];

			const TrackServiceDisposable = (Value: any): void => {
				const Dispose = AsDisposer(Value);

				if (Dispose) ServiceDisposables.push(Dispose);
			};

			// Wire per-group model changes so opening / closing / moving
			// a tab inside a group triggers FlushTabs. The wiring lasts
			// for the lifetime of the group; new groups inherit the
			// hook via `onDidAddGroup` re-flushing the snapshot.
			//
			// Per-group `onDidMoveEditor` covers the
			// `vscode.window.onDidChangeTextEditorViewColumn` event.
			// Stock VS Code fires when an editor is moved between groups
			// (split-view shuffle, drag-and-drop tab to another column,
			// `View: Move Editor to Group` command). The group's event
			// carries `{editor, target?}` - target identifies the
			// destination group when the move is cross-group.
			/** Sends the destination view column for an editor moved between groups. */
			const NotifyViewColumnChange = (
				MovedEditor: any,

				TargetGroup: any,
			) => {
				try {
					const URI =
						MovedEditor?.resource?.toString?.() ??
						MovedEditor?.editorInput?.resource?.toString?.() ??
						null;

					if (!URI) return;

					// Destination group's index → 1-based viewColumn.
					// Fall back to current activeGroup index if target
					// is omitted (intra-group move).
					const DestIdx =
						typeof TargetGroup?.index === "number"
							? TargetGroup.index
							: typeof EditorGroups.activeGroup?.index ===
								  "number"
								? EditorGroups.activeGroup.index
								: 0;

					Invoke("MountainIPCInvoke", {
						method: "sky:editor:viewColumnChanged",
						params: [{ uri: URI, viewColumn: DestIdx + 1 }],
					}).catch(() => {});
				} catch {
					/* swallow */
				}
			};

			/** Wires tab-change and editor-move listeners onto a group once. */
			const HookGroup = (G: any) => {
				try {
					if (!G || G.__celTabsHooked) return;

					G.__celTabsHooked = true;

					const GroupDisposables: Array<() => void> = [];

					const TrackGroupDisposable = (Value: any): void => {
						const Dispose = AsDisposer(Value);

						if (Dispose) GroupDisposables.push(Dispose);
					};

					// Event subscriptions return an IDisposable. Discarding it
					// leaked the listener and made VS Code's GC-based tracker
					// warn `[LEAKED DISPOSABLE]`
					// (EditorGroupView.onDidModelChange) when a closed group was
					// collected.
					TrackGroupDisposable(G.onDidModelChange?.(FlushTabs));

					TrackGroupDisposable(
						G.onDidMoveEditor?.((E: any) => {
							NotifyViewColumnChange(
								E?.editor ?? null,

								E?.target ?? G,
							);
						}),
					);

					G.__celTabDisposers = GroupDisposables;
				} catch {
					/* swallow */
				}
			};

			/** Releases the per-group listeners when the group is removed. */
			const UnhookGroup = (G: any) => {
				try {
					const GroupDisposables = G?.__celTabDisposers;

					if (Array.isArray(GroupDisposables)) {
						for (const Dispose of GroupDisposables.splice(0)) {
							try {
								Dispose();
							} catch {}
						}
					}

					if (G) {
						G.__celTabsHooked = false;

						G.__celTabDisposers = undefined;
					}
				} catch {
					/* swallow */
				}
			};

			TrackServiceDisposable(
				EditorGroups.onDidChangeActiveGroup?.(FlushTabs),
			);

			TrackServiceDisposable(EditorGroups.onDidAddGroup?.(FlushTabs));

			TrackServiceDisposable(
				EditorGroups.onDidRemoveGroup?.((G: any) => {
					UnhookGroup(G);

					FlushTabs();
				}),
			);

			for (const G of EditorGroups.groups ?? []) HookGroup(G);

			TrackServiceDisposable(EditorGroups.onDidAddGroup?.(HookGroup));
		}
	} catch {
		/* IEditorGroupsService absent at install */
	}
};
