/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Type/InstallEditorAndOutputDependencies.ts: install-time dependencies supplied by the Sky bridge installer.
 *
 * @module Bridge/InstallEditorAndOutput/Type/InstallEditorAndOutputDependencies
 */

import type Invoke from "./Invoke.js";

import type ResolveUIRequest from "./ResolveUIRequest.js";

import type Workbench from "./Workbench.js";

/** Install-time dependencies supplied by the Sky bridge installer. */
export default interface InstallEditorAndOutputDependencies {
	/** Register one `sky://` channel handler on the shared bridge. */
	Register: (
		Channel: string,

		Handler: (Payload: any) => void | Promise<void>,
	) => Promise<void>;

	/** Read the minimal workbench surface, or `null` before boot. */
	GetWorkbench: () => Workbench | null;

	/** Invoke one Mountain IPC command. */
	Invoke: Invoke;

	/** Build the renderer open argument for a URI-shaped source. */
	BuildOpenArg: (Source: unknown) => unknown;

	/** Resolve a pending Mountain UI request by identifier. */
	ResolveUIRequest: ResolveUIRequest;

	/** Return the in-memory output buffer for a channel id, creating it when absent. */
	GetOrCreateChannel: (ID: string, Name?: string) => string[];

	/** In-memory output channel buffers keyed by channel id. */
	OutputChannels: Map<string, string[]>;
}
