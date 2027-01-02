/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/CustomEditor/CreateCustomTextEditorNavigation.ts: builds a workbench-compatible `ICustomTextEditorNavigation` for one custom text editor.
 *
 * @module Bridge/InstallWebView/Function/CustomEditor/CreateCustomTextEditorNavigation
 */

import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";
import type WebViewRuntime from "../../Type/WebViewRuntime.js";
import MountainEffect from "../Bridge/MountainEffect.js";

/**
 * Builds a workbench-compatible `ICustomTextEditorNavigation` for one custom
 * text editor (the shape `CustomEditorInput.navigation` consumes:
 * `selection`, `onDidChangeSelection`, `onDidDispose`, `revealRange`,
 * `captureViewState`, `dispose`). Each operation is forwarded through
 * Mountain's `webview.customEditor.*` effects, which proxy the ext-host
 * reverse routes and record the navigation state; the ext host owns the
 * extension's navigation controller.
 */
export default (
	Runtime: WebViewRuntime,
	Handle: string | number,
	ViewType: string,
	Input: any,
	InitialSelection: any,
): any => {
	const SelectionListeners = new Set<() => void>();

	const DisposeListeners = new Set<() => void>();

	const States = new Set<number>();

	let NextState = 0;

	let Selection = InitialSelection;

	let Disposed = false;

	return {
		captureViewState: () => {
			if (Disposed) return { dispose: () => {} };

			const StateID = NextState;

			NextState += 1;

			States.add(StateID);

			void MountainEffect(
				Runtime,

				"webview.customEditor.captureViewState",

				{
					handle: Handle,

					stateID: StateID,

					viewType: ViewType,
				},
			).then((Captured: any) => {
				// `MountainEffect` resolves `undefined` when the effect failed
				// (the controller is gone or the request failed): drop the
				// state and release it like upstream's catch arm so a later
				// dispose does not ask to restore nothing.
				if (Captured === undefined && !Disposed) {
					States.delete(StateID);

					void MountainEffect(
						Runtime,

						"webview.customEditor.releaseViewState",

						{
							handle: Handle,

							stateID: StateID,

							viewType: ViewType,
						},
					);
				}
			});

			return {
				dispose: () => {
					if (!States.delete(StateID) || Disposed) return;

					void MountainEffect(
						Runtime,

						"webview.customEditor.restoreViewState",

						{
							handle: Handle,

							stateID: StateID,

							viewType: ViewType,
						},
					);
				},
			};
		},

		dispose: () => {
			if (Disposed) return;

			Disposed = true;

			States.clear();

			void MountainEffect(
				Runtime,
				"webview.customEditor.disposeNavigation",
				{
					handle: Handle,

					viewType: ViewType,
				},
			);

			for (const Listener of [...DisposeListeners]) {
				try {
					Listener();
				} catch {
					/* a listener failure must not break disposal */
				}
			}

			SelectionListeners.clear();

			DisposeListeners.clear();
		},

		get selection() {
			return Selection;
		},

		onDidChangeSelection: (Listener: () => void) => {
			SelectionListeners.add(Listener);

			return {
				dispose: () => {
					SelectionListeners.delete(Listener);
				},
			};
		},

		onDidDispose: (Listener: () => void) => {
			DisposeListeners.add(Listener);

			return {
				dispose: () => {
					DisposeListeners.delete(Listener);
				},
			};
		},

		revealRange: async (
			Range: any,

			NextSelection: any,

			PreserveFocus: boolean,

			Token?: any,
		) => {
			if (Disposed || Token?.isCancellationRequested) return;

			if (NextSelection) {
				for (const StateID of [...States]) {
					States.delete(StateID);

					void MountainEffect(
						Runtime,

						"webview.customEditor.releaseViewState",

						{
							handle: Handle,

							stateID: StateID,

							viewType: ViewType,
						},
					);
				}
			}

			await MountainEffect(
				Runtime,

				"webview.customEditor.revealRange",

				{
					handle: Handle,

					preserveFocus: !!PreserveFocus,

					range: Range,

					selection: NextSelection,

					viewType: ViewType,
				},
			);

			if (
				!PreserveFocus &&
				!Disposed &&
				!Token?.isCancellationRequested
			) {
				try {
					(Input?.group !== undefined
						? ReadCelService<any>(
								CelServiceKey.EditorGroups,
							)?.getGroup?.(Input.group)
						: undefined
					)?.focus?.();
				} catch {
					/* focus is best-effort */
				}
			}
		},

		updateSelection: (Next: any) => {
			if (Disposed) return;

			Selection = Next;

			for (const Listener of [...SelectionListeners]) {
				try {
					Listener();
				} catch {
					/* a listener failure must not break selection updates */
				}
			}
		},
	} satisfies any;
};
