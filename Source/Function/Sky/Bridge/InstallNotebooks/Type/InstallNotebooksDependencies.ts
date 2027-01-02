/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Type/InstallNotebooksDependencies.ts: install-time dependencies supplied by the Sky notebook bridge installer
 *
 * @module Bridge/InstallNotebooks/Type/InstallNotebooksDependencies
 */

import type Handler from "./Handler.js";

/** Install-time dependencies supplied by the Sky bridge installer. */
export default interface InstallNotebooksDependencies {
	/** Register one `sky://` channel handler on the shared bridge. */
	Register: (Channel: string, Handler: Handler) => Promise<void>;

	/** Register one cleanup callback to run when the bridge is torn down. */
	RegisterCleanup?: (Cleanup: () => void) => void;
}

