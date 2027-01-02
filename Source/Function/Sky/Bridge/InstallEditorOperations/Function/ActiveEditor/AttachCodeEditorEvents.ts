/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/ActiveEditor/AttachCodeEditorEvents.ts: attaches the active-editor, selection, scroll and options forwarders once the code-editor service exposes its event.
 *
 * @module Bridge/InstallEditorOperations/Function/ActiveEditor/AttachCodeEditorEvents
 */

import { ScheduleTimeout, SystemClock, type Timer } from "@codeeditorland/common/Target/Function/Clock.js";

import { SkyEditorOperationsAdapter } from "../../../../../../Generated/Bridge/SkyBridgeAdapters/EditorOperations.js";

import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";

import type EditorOperationsRuntime from "../../Type/EditorOperationsRuntime.js";

// ---- Sky → Mountain: push active editor and selection state ----
// Wire into the workbench's ICodeEditorService events so Mountain
// (and through it, Cocoon) always knows the current editor and
// selection.

/**
 * Attaches the active-editor/selection/scroll/options forwarders once
 * `ICodeEditorService.onDidChangeActiveCodeEditor` is exposed. Idempotent:
 * re-run from `cel:services-ready` when the workbench services arrive late.
 */
export default (Runtime: EditorOperationsRuntime): void => {
	const { GetServices, Invoke } = Runtime.Dependencies;

	if (
		Runtime.CodeEditorEventsAttached ||
		SkyEditorOperationsAdapter.NativeExtensionHostOwns()
	)
		return;

	try {
		const CodeEditorService = ReadCelService<any>(
			CelServiceKey.CodeEditorService,
			GetServices(),
		);

		if (
			typeof CodeEditorService?.onDidChangeActiveCodeEditor !==
			"function"
		)
			return;

		Runtime.CodeEditorEventsAttached = true;

		// Resolve the view column (1-based) for the active editor group.
		// `EditorGroups.activeGroup.index` is 0-based, so we add 1.
		// Falls back to 1 when the service isn't yet available.
		/** Resolves the active group's 1-based view column, defaulting to `1`. */
		const GetViewColumn = (): number => {
			try {
				const Index = ReadCelService<any>(
					CelServiceKey.EditorGroups,
					GetServices(),
				)?.activeGroup?.index;

				return typeof Index === "number" ? Index + 1 : 1;
			} catch {
				return 1;
			}
		};

		// Single onDidChangeActiveCodeEditor subscription handles both
		// sky:editor:activeChanged AND selection-change wiring. Two separate
		// subscriptions caused the service event to fire twice on every editor
		// switch - once per listener - doubling all downstream IPC calls.
		{
			// Disposers for the active editor's selection, scroll and
			// options listeners. All of them are released on the next
			// editor switch; dropping the scroll/options disposables made
			// VS Code's dev disposable tracker report `[LEAKED DISPOSABLE]`
			// once the previous editor was collected.
			const ActiveEditorDisposables: Array<() => void> = [];

			/** Track an event subscription returned as IDisposable or a cleanup function. */
			const KeepDisposable = (Value: any): void => {
				if (Value && typeof Value.dispose === "function") {
					ActiveEditorDisposables.push(() => Value.dispose());
				} else if (typeof Value === "function") {
					ActiveEditorDisposables.push(Value);
				}
			};

			/** Release every listener owned by the previously active editor. */
			const ReleaseActiveEditorDisposables = (): void => {
				for (const Dispose of ActiveEditorDisposables.splice(0)) {
					try {
						Dispose();
					} catch {}
				}
			};

			// Shared across editor switches so the teardown below can
			// clear a flush still pending from the previous editor.
			let ScrollFlushTimer: Timer | undefined;

			CodeEditorService.onDidChangeActiveCodeEditor((Ed: any) => {
				// Fire active-editor IPC (was the first standalone subscription).
				try {
					const URI = Ed?.getModel?.()?.uri?.toString?.();

					if (URI) {
						Invoke("MountainIPCInvoke", {
							method: "sky:editor:activeChanged",
							params: [
								{
									selections: Ed?.getSelections?.() ?? [],
									uri: URI,
									viewColumn: GetViewColumn(),
								},
							],
						}).catch(() => {});
					}
				} catch {}

				// Dispose the previous editor's listeners to prevent
				// unbounded accumulation (one permanent listener set per
				// switch) and to release their disposables.
				ReleaseActiveEditorDisposables();

				ScrollFlushTimer?.Cancel();

				ScrollFlushTimer = undefined;

				if (!Ed) return;

				KeepDisposable(
					Ed.onDidChangeCursorSelection?.((E: any) => {
						try {
							const URI = Ed.getModel?.()?.uri?.toString?.();

							if (!URI) return;

							Invoke("MountainIPCInvoke", {
								method: "sky:editor:selectionChanged",
								params: [
									{
										selections: E?.selection
											? [
													E.selection,
													...(E.secondarySelections ??
														[]),
												]
											: [],
										uri: URI,
										viewColumn: GetViewColumn(),
									},
								],
							}).catch(() => {});
						} catch {}
					}),
				);

				// Scroll / visible-ranges change. Monaco's
				// `onDidScrollChange` fires per frame while the user
				// scrolls; debounce to 60ms so we ship at most ~16fps
				// of IPC. Payload mirrors VS Code's
				// `TextEditorVisibleRangesChangeEvent` shape - a
				// single `visibleRanges` array. Subscribers (code lens
				// providers, "Open Reference in Peek View", `vscode.git`'s
				// minimap) consume this to lazy-load decorations.
				const ScrollDisposable = Ed.onDidScrollChange?.(() => {
					if (ScrollFlushTimer !== undefined) return;

					ScrollFlushTimer = ScheduleTimeout(
						SystemClock,

						() => {
							ScrollFlushTimer = undefined;

							try {
								const URI =
									Ed.getModel?.()?.uri?.toString?.();

								if (!URI) return;

								const VisibleRanges =
									typeof Ed.getVisibleRanges ===
									"function"
										? Ed.getVisibleRanges()
										: [];

								Invoke("MountainIPCInvoke", {
									method: "sky:editor:visibleRangesChanged",
									params: [
										{
											uri: URI,
											viewColumn: GetViewColumn(),
											visibleRanges: VisibleRanges,
										},
									],
								}).catch(() => {});
							} catch {
								/* swallow */
							}
						},

						60,
					);
				});

				KeepDisposable(ScrollDisposable);

				// Editor option changes (tab size, word wrap, etc.).
				// VS Code exposes `TextEditorOptions`; the workbench's
				// option-mutation surfaces fire `onDidChangeConfiguration`
				// on Monaco. Forward the resolved options so the
				// `vscode.window.onDidChangeTextEditorOptions` event
				// fires for extensions reading active editor options.
				const ConfigurationDisposable =
					Ed.onDidChangeConfiguration?.((E: any) => {
						try {
							const URI = Ed.getModel?.()?.uri?.toString?.();

							if (!URI) return;

							const TabSize = Ed.getOptions?.()?.get?.(
								/* EditorOption.tabSize */ undefined,
							);

							const InsertSpaces =
								Ed.getModel?.()?.getOptions?.()
									?.insertSpaces;

							Invoke("MountainIPCInvoke", {
								method: "sky:editor:optionsChanged",
								params: [
									{
										options: {
											changedConfiguration: E,
											insertSpaces:
												typeof InsertSpaces ===
												"boolean"
													? InsertSpaces
													: undefined,
											tabSize:
												typeof TabSize === "number"
													? TabSize
													: undefined,
										},
										uri: URI,
										viewColumn: GetViewColumn(),
									},
								],
							}).catch(() => {});
						} catch {
							/* swallow */
						}
					});

				KeepDisposable(ConfigurationDisposable);
			});
		}
	} catch {
		/* workbench events unavailable at install */
	}
};
