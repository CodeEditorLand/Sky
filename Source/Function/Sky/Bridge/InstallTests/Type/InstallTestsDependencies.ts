/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Type/InstallTestsDependencies.ts: install-time dependencies supplied by the Sky testing bridge installer
 *
 * @module Bridge/InstallTests/Type/InstallTestsDependencies
 */

import type Handler from "./Handler.js";

/** Install-time dependencies supplied by the Sky bridge installer. */
export default interface InstallTestsDependencies {
	/** Register one `sky://` channel handler on the shared bridge. */
	Register: (Channel: string, Handler: Handler) => Promise<void>;

	/** Register one cleanup callback to run when the bridge is torn down. */
	RegisterCleanup?: (Cleanup: () => void) => void;
}
