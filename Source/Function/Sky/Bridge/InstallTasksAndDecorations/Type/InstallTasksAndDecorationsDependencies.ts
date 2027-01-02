/**
 * # Sky/Source/Function/Sky/Bridge/InstallTasksAndDecorations/Type/InstallTasksAndDecorationsDependencies.ts: install-time dependencies supplied by the Sky tasks and decorations bridge installer
 *
 * @module Bridge/InstallTasksAndDecorations/Type/InstallTasksAndDecorationsDependencies
 */

import type { Handler } from "../../Relay.js";

/** Install-time dependencies supplied by the Sky bridge installer. */
export default interface InstallTasksAndDecorationsDependencies {
	/** Register one `sky://` channel handler on the shared bridge. */
	Register: (Channel: string, Handler: Handler) => Promise<void>;
}
