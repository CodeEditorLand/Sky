/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/Bridge/DispatchDOM.ts: dispatches one custom DOM event when a window is available
 *
 * @module Bridge/InstallNotebooks/Function/Bridge/DispatchDOM
 */

/** Dispatches one custom DOM event when a window is available. */
const DispatchDOM = (Name: string, Detail: unknown): void => {
	try {
		if (typeof window !== "undefined" && window.dispatchEvent) {
			window.dispatchEvent(new CustomEvent(Name, { detail: Detail }));
		}
	} catch {
		/* DOM mirror is best-effort */
	}
};

export default DispatchDOM;

