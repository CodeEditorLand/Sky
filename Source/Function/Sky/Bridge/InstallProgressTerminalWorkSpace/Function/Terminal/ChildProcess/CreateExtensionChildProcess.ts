/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/ChildProcess/CreateExtensionChildProcess.ts: builds the `ITerminalChildProcess` used by a custom-PTY extension terminal.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/ChildProcess/CreateExtensionChildProcess
 */

import {
	ScheduleTimeout,
	SystemClock,
} from "@codeeditorland/common/Target/Function/Clock.js";

import type ProgressTerminalWorkSpaceRuntime from "../../../Type/ProgressTerminalWorkSpaceRuntime.js";
import type TerminalChildProcessLike from "../../../Type/TerminalChildProcessLike.js";
import CocoonNotify from "../../Bridge/CocoonNotify.js";
import CreateEvent from "./CreateEvent.js";

/**
 * Builds the `ITerminalChildProcess` used by a custom-PTY extension
 * terminal. Input/resize are forwarded by the instance listeners (not
 * here), so `input`/`resize` stay no-ops to avoid a double send.
 */
export default (
	Runtime: ProgressTerminalWorkSpaceRuntime,

	HostID: number,
): TerminalChildProcessLike => {
	const OnProcessData = CreateEvent<string>();

	const OnProcessReady = CreateEvent<{
		pid: number;

		cwd: string;

		windowsPty?: undefined;
	}>();

	const OnStart = CreateEvent<void>();

	const OnInput = CreateEvent<string>();

	const OnBinary = CreateEvent<string>();

	const OnResize = CreateEvent<{ cols: number; rows: number }>();

	const OnAcknowledgeDataEvent = CreateEvent<number>();

	const OnShutdown = CreateEvent<boolean>();

	const OnRequestInitialCWD = CreateEvent<void>();

	const OnRequestCWD = CreateEvent<void>();

	const OnDidChangeProperty = CreateEvent<unknown>();

	const OnProcessExit = CreateEvent<number | undefined>();

	const PushResolver = (
		Resolvers: globalThis.Map<number, Array<(Value: string) => void>>,

		Resolve: (Value: string) => void,
	): void => {
		const Pending = Resolvers.get(HostID) ?? [];

		Pending.push(Resolve);

		Resolvers.set(HostID, Pending);
	};

	return {
		acknowledgeDataEvent: (CharCount: number) => {
			if (typeof CharCount === "number" && CharCount > 0) {
				CocoonNotify("$acceptProcessAckDataEvent", {
					charCount: CharCount,
					id: HostID,
				});
			}
		},

		clearBuffer: () => {},

		getCwd: () =>
			new Promise<string>((Resolve) => {
				PushResolver(Runtime.PendingCWDResolvers, Resolve);

				OnRequestCWD.Fire(undefined);

				CocoonNotify("$acceptProcessRequestCwd", {
					id: HostID,
				});
			}),

		getInitialCwd: () =>
			new Promise<string>((Resolve) => {
				PushResolver(Runtime.PendingInitialCWDResolvers, Resolve);

				OnRequestInitialCWD.Fire(undefined);

				CocoonNotify("$acceptProcessRequestInitialCwd", {
					id: HostID,
				});
			}),

		id: 0,

		// Every write reaches the child process (`write`, `sendText`,
		// `runCommand`, the pre-launch queue), so this is the one input
		// path to Cocoon; the instance listener skips bridge-created
		// instances to avoid a double send.
		input: (Data: string) => {
			OnInput.Fire(Data);

			CocoonNotify("$acceptProcessInput", {
				data: Data,
				id: HostID,
			});
		},

		onAcknowledgeDataEvent: OnAcknowledgeDataEvent.Event,

		onBinary: OnBinary.Event,

		onDidChangeProperty: OnDidChangeProperty.Event,

		onInput: OnInput.Event,

		onProcessData: OnProcessData.Event,

		onProcessExit: OnProcessExit.Event,

		onProcessReady: OnProcessReady.Event,

		onRequestCwd: OnRequestCWD.Event,

		onRequestInitialCwd: OnRequestInitialCWD.Event,

		onResize: OnResize.Event,

		onShutdown: OnShutdown.Event,

		onStart: OnStart.Event,

		processBinary: async (Data: string) => {
			OnBinary.Fire(Data);
		},

		refreshProperty: async () => {
			throw new Error(
				"refreshProperty not implemented on extension host",
			);
		},

		// Forwarded by the instance's `onDimensionsChanged` listener.
		resize: (Cols: number, Rows: number) => {
			OnResize.Fire({ cols: Cols, rows: Rows });
		},

		sendSignal: () => {},

		setUnicodeVersion: async () => {},

		shouldPersist: false,

		shutdown: (Immediate: boolean) => {
			OnShutdown.Fire(Immediate);

			// A terminal that already exited (Mountain sent the closed
			// notification first) must not send a second shutdown.
			if (Runtime.ClosingTerminals.has(HostID)) return;

			CocoonNotify("$acceptProcessShutdown", {
				id: HostID,
				immediate: Immediate,
			});
		},

		start: async () => {
			OnStart.Fire(undefined);

			// The ext host's Pseudoterminal.open already ran from Mountain's
			// `$startExtensionTerminal`; report readiness so the workbench
			// process manager leaves the Launching state.
			ScheduleTimeout(
				SystemClock,

				() => {
					OnProcessReady.Fire({
						cwd: "",
						pid: 0,
						windowsPty: undefined,
					});
				},

				0,
			);

			return undefined;
		},

		updateProperty: async () => {},
	};
};
