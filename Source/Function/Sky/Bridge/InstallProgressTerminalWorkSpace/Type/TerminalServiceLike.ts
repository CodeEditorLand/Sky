/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Type/TerminalServiceLike.ts: minimal terminal service shape used by the extension-PTY forwarding.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Type/TerminalServiceLike
 */

import type TerminalInstanceLike from "./TerminalInstanceLike.js";

/** Minimal terminal service shape used by the extension-PTY forwarding. */
export default interface TerminalServiceLike {
	instances?: TerminalInstanceLike[];

	onDidChangeInstances?: (Callback: () => void) => unknown;

	onAnyInstanceSelectionChange?: (
		Callback: (Instance: TerminalInstanceLike) => void,
	) => unknown;

	createTerminal?: (Options: unknown) => Promise<TerminalInstanceLike>;
}
