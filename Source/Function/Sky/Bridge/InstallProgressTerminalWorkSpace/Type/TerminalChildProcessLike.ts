/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Type/TerminalChildProcessLike.ts: minimal `ITerminalChildProcess` shape the workbench consumes for a custom PTY.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Type/TerminalChildProcessLike
 */

/** Minimal `ITerminalChildProcess` shape the workbench consumes for a custom PTY. */
export default interface TerminalChildProcessLike {
	acknowledgeDataEvent: (CharCount: number) => void;

	clearBuffer: () => void;

	getCwd: () => Promise<string>;

	getInitialCwd: () => Promise<string>;

	id: number;

	input: (Data: string) => void;

	onAcknowledgeDataEvent: (Callback: (Count: number) => void) => unknown;

	onBinary: (Callback: (Data: string) => void) => unknown;

	onDidChangeProperty: (Callback: (Property: unknown) => void) => unknown;

	onInput: (Callback: (Data: string) => void) => unknown;

	onProcessData: (Callback: (Data: string) => void) => unknown;

	onProcessExit: (Callback: (Code: number | undefined) => void) => unknown;

	onProcessReady: (
		Callback: (Event: {
			pid: number;

			cwd: string;

			windowsPty?: undefined;
		}) => void,
	) => unknown;

	onRequestCwd: (Callback: () => void) => unknown;

	onRequestInitialCwd: (Callback: () => void) => unknown;

	onResize: (
		Callback: (Event: { cols: number; rows: number }) => void,
	) => unknown;

	onShutdown: (Callback: (Immediate: boolean) => void) => unknown;

	onStart: (Callback: () => void) => unknown;

	processBinary: (Data: string) => Promise<void>;

	refreshProperty: (Type: unknown) => Promise<unknown>;

	resize: (Cols: number, Rows: number) => void;

	sendSignal: (Signal: string) => void;

	setUnicodeVersion: (Version: "6" | "11") => Promise<void>;

	shouldPersist: boolean;

	shutdown: (Immediate: boolean) => void;

	start: () => Promise<undefined>;

	updateProperty: (Type: unknown, Value: unknown) => Promise<void>;
}
