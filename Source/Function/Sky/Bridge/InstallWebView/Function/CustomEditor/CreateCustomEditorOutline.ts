/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/CustomEditor/CreateCustomEditorOutline.ts: builds a workbench-compatible `CustomEditorOutline` for one custom editor.
 *
 * @module Bridge/InstallWebView/Function/CustomEditor/CreateCustomEditorOutline
 */

import type WebViewRuntime from "../../Type/WebViewRuntime.js";

import MountainEffect from "../Bridge/MountainEffect.js";

/**
 * Builds a workbench-compatible `CustomEditorOutline` for one custom editor
 * (the shape `customEditorOutline.js` consumes: `symbols`, `allSymbols`,
 * `activeSymbol`, `onDidChange`, `revealSymbol`, `dispose`). The workbench
 * `CustomEditorOutlineCreator` matches `CustomEditorInput && input.outline`
 * and builds the Outline view, breadcrumbs and Go to Symbol model from it.
 */
export default (Runtime: WebViewRuntime, Handle: string | number, ViewType: string): any => {
	const Listeners = new Set<(Event: any) => void>();

	/** Flattens the symbol tree in document order (ids are preorder indices). */
	const Flatten = (Level: any): any[] =>
		Array.isArray(Level)
			? Level.flatMap((Symbol: any) => [
					Symbol,

					...Flatten(Symbol?.children ?? []),
				])
			: [];

	let Version = 0;

	const Outline: any = {
		activeSymbol: undefined,

		allSymbols: [],

		dispose: () => {
			Listeners.clear();
		},

		onDidChange: (Listener: (Event: any) => void) => {
			Listeners.add(Listener);

			return {
				dispose: () => {
					Listeners.delete(Listener);
				},
			};
		},

		revealSymbol: async (
			Symbol: any,

			PreserveFocus: boolean,

			BeforeReveal?: () => void,
		) => {
			// Ignore symbols of an earlier version (e.g. a picker that was
			// open when the outline changed), mirroring upstream.
			if (!Outline.allSymbols.includes(Symbol)) return;

			try {
				BeforeReveal?.();
			} catch {
				/* focus failure must not block reveal */
			}

			await MountainEffect(Runtime, 
				"webview.customEditor.revealSymbol",

				{
					handle: Handle,

					preserveFocus: !!PreserveFocus,

					symbol: Symbol?.id,

					version: Version,

					viewType: ViewType,
				},
			);
		},

		symbols: [],

		update: (NextVersion: number, Symbols: any, Active: any) => {
			if (Symbols) {
				Version =
					typeof NextVersion === "number" ? NextVersion : Version;

				Outline.symbols = Array.isArray(Symbols) ? Symbols : [];

				Outline.allSymbols = Flatten(Outline.symbols);
			}

			const ActiveID =
				typeof Active === "number" ? Active : Number(Active);

			Outline.activeSymbol = Outline.allSymbols.find(
				(Symbol: any) => Symbol?.id === ActiveID,
			);

			for (const Listener of [...Listeners]) {
				try {
					Listener(
						Symbols ? {} : { affectOnlyActiveElement: true },
					);
				} catch {
					/* a listener failure must not break the outline */
				}
			}
		},
	};

	return Outline;
};
