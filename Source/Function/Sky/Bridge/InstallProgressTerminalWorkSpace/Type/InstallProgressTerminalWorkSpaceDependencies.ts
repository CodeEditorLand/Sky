/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Type/InstallProgressTerminalWorkSpaceDependencies.ts: install-time dependencies supplied by the Sky bridge installer.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Type/InstallProgressTerminalWorkSpaceDependencies
 */

import type Workbench from "./Workbench.js";

/** Install-time dependencies supplied by the Sky bridge installer. */
export default interface InstallProgressTerminalWorkSpaceDependencies {
	/** Register one `sky://` channel handler on the shared bridge. */
	Register: (
		Channel: string,

		Handler: (Payload: unknown) => void,
	) => Promise<void>;

	/** Read the minimal workbench command surface, or `null` before boot. */
	GetWorkbench: () => Workbench | null;

	/** Show one workbench progress notification. */
	ShowProgress: (ID: string, Title?: string, Cancellable?: boolean) => void;

	/** Update one workbench progress notification. */
	UpdateProgress: (ID: string, Message?: string, Increment?: number) => void;

	/** Dismiss one workbench progress notification. */
	DismissProgress: (ID: string) => void;
}
