/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Type/TerminalInstanceLike.ts: minimal terminal instance shape used by the extension-PTY forwarding.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Type/TerminalInstanceLike
 */

/** Minimal terminal instance shape used by the extension-PTY forwarding. */
export default interface TerminalInstanceLike {
	instanceId?: number;

	selection?: string;

	title?: string;

	shellType?: string;

	cols?: number;

	rows?: number;

	maxCols?: number;

	maxRows?: number;

	processId?: number;

	shellLaunchConfig?: {
		customPtyImplementation?: unknown;

		extHostTerminalId?: string;

		isExtensionCustomPtyTerminal?: boolean;
	};

	onDidInputData?: (Callback: (Data: string) => void) => unknown;

	onDimensionsChanged?: (Callback: () => void) => unknown;

	onMaximumDimensionsChanged?: (Callback: () => void) => unknown;

	onTitleChanged?: (Callback: (Instance: unknown) => void) => unknown;

	onDidChangeShellType?: (Callback: () => void) => unknown;

	dispose?: () => void;

	rename?: (Title: string) => void;

	xterm?: { raw?: { write?: (Data: string) => void } };
}
