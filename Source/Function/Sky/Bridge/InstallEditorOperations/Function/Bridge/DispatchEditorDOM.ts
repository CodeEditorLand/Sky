/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/Bridge/DispatchEditorDOM.ts: dispatches one custom DOM event when a window is available.
 *
 * @module Bridge/InstallEditorOperations/Function/Bridge/DispatchEditorDOM
 */

/** Dispatches one custom DOM event when a window is available. */
export default (Name: string, Detail: unknown): void => {
	try {
		if (typeof window !== "undefined" && window.dispatchEvent) {
			window.dispatchEvent(new CustomEvent(Name, { detail: Detail }));
		}
	} catch {
		/* swallow - never break the bridge */
	}
};
