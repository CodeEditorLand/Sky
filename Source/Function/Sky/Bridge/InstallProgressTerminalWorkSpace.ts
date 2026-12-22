/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace.ts: installs the progress, terminal and workspace channel handlers.
 *
 * ## Contract
 *
 * - Default export `(Dependencies) -> Promise<void>` taking `Register`, `GetWorkbench`, `ShowProgress`, `UpdateProgress`, `DismissProgress`; awaits `Register` for sixteen `SkyEvent` channels: `ProgressStart`, `ProgressBegin`, `ProgressUpdate`, `ProgressReport`, `ProgressComplete`, `ProgressEnd`, `NotificationProgressBegin`, `NotificationProgressUpdate`, `NotificationProgressEnd`, `TerminalShow`, `TerminalHide`, `TerminalResize`, `TerminalCreate`, `TerminalData`, `TerminalExit` and `WorkSpacesChanged`.
 * - Progress: payload ids are read from `id` or fall back to `handle` (Mountain's `ShowProgress`/`ReportProgress` and Vine's relayed `progress.complete` send `handle`, while `SkyEmit` sends `id`). `ProgressStart` and `ProgressBegin` share one handler, `ProgressUpdate` and `ProgressReport` share one handler, and `ProgressComplete`, `ProgressEnd` and `NotificationProgressEnd` share one handler; `NotificationProgressBegin` and `NotificationProgressUpdate` route into the same start/update handlers, so Mountain's `sky://notification/progress-*` channels drive the workbench progress instead of only a DOM relay. A start with `cancellable === true` goes through `__CEL_SERVICES__.Progress.withProgress({ location: 15, cancellable: true, title })` when available, whose cancel callback sends `cocoon:notify` `progress.cancel` with `{ handle: ID }`; otherwise `ShowProgress` is called. Updates report through the tracked `Report` or fall back to `UpdateProgress`; complete/end resolve the tracked entry or fall back to `DismissProgress`.
 * - Terminal: `TerminalShow` and `TerminalHide` execute `workbench.action.terminal.focus` and `workbench.action.closePanel`; `TerminalResize`, `TerminalCreate`, `TerminalData` and `TerminalExit` relay `cel:terminal:resize` (`{ cols, id, rows }`), `cel:terminal:create` (`{ id, name, pid }`), `cel:terminal:data` (`{ data, id }`) and `cel:terminal:exit` (`{ id }`).
 * - `TerminalData` whose string contains `\x1b]633;` is scanned for OSC 633 `A`/`B`/`C`/`D`/`E`/`P` sequences and reported through `MountainIPCInvoke` methods `localPty:setShellIntegrationActive`, `localPty:setInteracted`, `localPty:setCwd`, `localPty:shellExecutionStart` and `localPty:shellExecutionEnd`.
 * - `WorkSpacesChanged` relays `cel:workspaces:changed` with `{ added, folders, removed }`.
 * - `MUST NOT` let a handler throw: every service access and Tauri call is wrapped and failures are swallowed.
 * - `MUST` wire `__CEL_SERVICES__.Terminal.onDidChangeActiveInstance` (sending `localPty:setActive` with the instance id or `null`) immediately when the service exists, else once on `cel:services-ready`.
 *
 * ## Limits
 *
 * - Does not validate payload shapes: fields are read through casts and may be `undefined`.
 * - Does not unsubscribe `onDidChangeActiveInstance` and does not remove the `cel:services-ready` listener.
 * - Never resets `IntegrationActivated` or `InteractedTerminals`: both are sticky per terminal id for the page lifetime.
 * - Does not parse an OSC 633 sequence split across two terminal data chunks; a `633;D` without an exit code reports `-1`.
 * - Does not retry a failed `MountainIPCInvoke`; the rejected promise is discarded.
 * - Does not surface a failed `executeCommand`; the result's `catch` is swallowed.
 *
 * Because: each channel has one handler and grouping them here avoids sprawling across eleven tiny files.
 */
import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import { TauriInvoke } from "../../Polyfill/Tauri.js";

import { Relay } from "./Relay.js";

/** Result of `executeCommand` as seen here: only an optional `catch` is used. */
type ExecResult = { catch?: (handler: () => unknown) => unknown };

/** Minimal workbench shape needed to run a command by id. */
interface Workbench {

	/** Command service; `executeCommand` is the only method used. */
	commands: { executeCommand: (id: string, ...args: unknown[]) => unknown };
}

/** Register the progress, terminal and workspace handlers on the shared Sky bridge. */
export default async (Dependencies: {
	Register: (
		Channel: string,

		Handler: (Payload: unknown) => void,
	) => Promise<void>;

	GetWorkbench: () => Workbench | null;

	ShowProgress: (ID: string, Title?: string, Cancellable?: boolean) => void;

	UpdateProgress: (ID: string, Message?: string, Increment?: number) => void;

	DismissProgress: (ID: string) => void;
}): Promise<void> => {

	const {
		Register,

		GetWorkbench,

		ShowProgress,

		UpdateProgress,

		DismissProgress,
	} = Dependencies;

	// Cancellable progress goes through `IProgressService.withProgress`
	// directly: its third argument (`onDidCancel`) is the only workbench
	// hook for the notification's Cancel button, and the injected
	// `ShowProgress` helper does not surface it. Entries are tracked here
	// so update/complete/end route to the same workbench progress, and the
	// cancel click is forwarded to the extension host as a
	// `progress.cancel` notification keyed by the start handle.
	/** Tracked cancellable progress entries keyed by progress id. */
	const CancellableProgress = new Map<
		string,

		{
			Resolve: () => void;

			Report?: {
				report(Value: { message?: string; increment?: number }): void;
			};
		}

	>();

	/** Tell the extension host that the user cancelled the progress with this handle. */
	const NotifyProgressCancel = (Handle: string): void => {
		try {
			const Tauri = TauriInvoke();

			if (typeof Tauri !== "function") return;

			Tauri("MountainIPCInvoke", {
				method: "cocoon:notify",
				params: ["progress.cancel", { handle: Handle }],
			}).catch(() => {});
		} catch {
			/* swallow */
		}
	};

	/** Open a cancellable workbench notification; `false` when `IProgressService` is unavailable. */
	const StartCancellableProgress = (ID: string, Title?: string): boolean => {
		const Svc = globalThis.__CEL_SERVICES__?.Progress;

		if (typeof Svc?.withProgress !== "function") return false;

		try {
			// Placeholder entry so updates arriving before the task callback
			// runs still resolve to this progress instead of falling through.
			CancellableProgress.set(ID, { Resolve: () => {} });

			Svc.withProgress(
				{
					cancellable: true,
					// 15 = ProgressLocation.Notification.
					location: 15,
					title: Title ?? "Working...",
				},

				(Report: {
					report(Value: {
						message?: string;

						increment?: number;
					}): void;
				}) =>
					new Promise<void>((Resolve) => {
						const Entry = CancellableProgress.get(ID);

						if (!Entry) {
							// Completed or cancelled before the task ran.
							Resolve();

							return;
						}

						Entry.Resolve = Resolve;

						Entry.Report = Report;
					}),

				() => {
					CancellableProgress.delete(ID);

					NotifyProgressCancel(ID);
				},
			);

			return true;
		} catch {
			CancellableProgress.delete(ID);

			return false;
		}
	};

	/** Resolve and drop a tracked cancellable entry; `false` when the id is not tracked. */
	const EndCancellableProgress = (ID: string): boolean => {
		const Entry = CancellableProgress.get(ID);

		if (!Entry) return false;

		CancellableProgress.delete(ID);

		try {
			Entry.Resolve();
		} catch {
			/* swallow */
		}

		return true;
	};

	/** Start a progress item; shared by `ProgressStart`, `ProgressBegin` and `NotificationProgressBegin`. */
	const HandleProgressStart = (Raw: unknown): void => {
		const { id, handle, title, cancellable } = Raw as {
			id?: string;

			handle?: string | number;

			title?: string;

			cancellable?: boolean;
		};

		const ID = String(id ?? handle ?? "");

		if (cancellable === true && StartCancellableProgress(ID, title)) return;

		ShowProgress(ID, title, cancellable);
	};

	/** Report progress; shared by `ProgressUpdate`, `ProgressReport` and `NotificationProgressUpdate`. */
	const HandleProgressUpdate = (Raw: unknown): void => {
		const { id, handle, message, increment } = Raw as {
			id?: string;

			handle?: string | number;

			message?: string;

			increment?: number;
		};

		const ID = String(id ?? handle ?? "");

		const Entry = CancellableProgress.get(ID);

		if (Entry) {
			try {
				Entry.Report?.report({ increment, message });
			} catch {
				/* swallow */
			}

			return;
		}

		UpdateProgress(ID, message, increment);
	};

	/** Finish a progress item; shared by `ProgressComplete`, `ProgressEnd` and `NotificationProgressEnd`. */
	const HandleProgressEnd = (Raw: unknown): void => {
		const { id, handle } = Raw as {
			id?: string;

			handle?: string | number;
		};

		const ID = String(id ?? handle ?? "");

		if (EndCancellableProgress(ID)) return;

		DismissProgress(ID);
	};

	await Register(SkyEvent.ProgressStart, HandleProgressStart);

	// Mountain's `ProgressBegin` (`sky://progress/begin`) carries
	// `{ id, location, title, cancellable }`; the location is ignored.
	await Register(SkyEvent.ProgressBegin, HandleProgressStart);

	await Register(SkyEvent.ProgressUpdate, HandleProgressUpdate);

	// Mountain's `ProgressReport` (`sky://progress/report`) carries
	// `{ id, increment, message }` and reports into the same entry.
	await Register(SkyEvent.ProgressReport, HandleProgressUpdate);

	await Register(SkyEvent.ProgressComplete, HandleProgressEnd);

	// `sky://progress/end` is a separate SkyEvent (SkyEvent::ProgressEnd)
	// emitted by Mountain's Wind-IPC progress handlers. Without this handler
	// Wind-initiated progress bars never dismiss in Sky.
	await Register(SkyEvent.ProgressEnd, HandleProgressEnd);

	// Mountain's notification progress channels carry the same payload shapes
	// (`{ id, title, cancellable }`, `{ id, increment, message }`, `{ id }`);
	// route them into the workbench progress handlers instead of the plain
	// DOM relays that previously lived in `InstallSimpleRelays`.
	await Register(SkyEvent.NotificationProgressBegin, HandleProgressStart);

	await Register(SkyEvent.NotificationProgressUpdate, HandleProgressUpdate);

	await Register(SkyEvent.NotificationProgressEnd, HandleProgressEnd);

	/** Execute a workbench command by id, discarding its promise and any rejection. */
	const TerminalCommand = (ID: string): void => {
		const Result = GetWorkbench()?.commands.executeCommand(
			ID,
		) as ExecResult;

		Result?.catch?.(() => undefined);
	};

	await Register(SkyEvent.TerminalShow, () =>
		TerminalCommand("workbench.action.terminal.focus"),
	);

	await Register(SkyEvent.TerminalHide, () =>
		TerminalCommand("workbench.action.closePanel"),
	);

	/** Build a handler that relays its payload under the named `cel:*` DOM event. */
	const TerminalDispatch = (Type: string) => (Detail: unknown) => {
		Relay(Type, Detail);
	};

	await Register(SkyEvent.TerminalResize, (Raw: unknown) => {
		const { id, cols, rows } = Raw as {
			id: string;

			cols?: number;

			rows?: number;
		};

		TerminalDispatch("cel:terminal:resize")({ cols, id, rows });
	});

	await Register(SkyEvent.TerminalCreate, (Raw: unknown) => {
		const { id, name, pid } = Raw as {
			id: string;

			name?: string;

			pid?: number;
		};

		TerminalDispatch("cel:terminal:create")({ id, name, pid });
	});

	// OSC 633 relay: parse shell integration sequences from terminal data
	// and forward to Mountain → Cocoon so extensions can read
	// `terminal.shellIntegration.cwd` and detect integration activation.
	//
	//   OSC 633 ; A  = prompt start (integration active signal)
	//   OSC 633 ; C  = command output begins (execution started)
	//   OSC 633 ; D[;<exitCode>] = command finished
	//   OSC 633 ; E ; <commandLine> = explicit command-line capture
	//   OSC 633 ; P ; cwd=<path>  = current working directory update
	/** Match OSC 633 `P` with `cwd=`; group 1 is the percent-encoded path. */
	const OscCwdPattern = /\x1b\]633;P;cwd=([^\x07\x1b]*)\x07/g;

	/** Match OSC 633 `D` with an optional exit code; group 1 is the code when present. */
	const OscEndPattern = /\x1b\]633;D(?:;(-?\d+))?\x07/g;

	/** Match OSC 633 `E` with the command line; group 1 is the percent-encoded command. */
	const OscCmdLinePattern = /\x1b\]633;E;([^\x07\x1b]*)\x07/g;

	// Terminals for which we have already notified integration activation.
	/** Terminal ids that have already reported shell-integration activation. */
	const IntegrationActivated = new globalThis.Set<number>();

	// Per-terminal in-flight execution snapshot. Holds the most recent
	// command-line + cwd seen via OSC 633 ; E / ; P so the eventual
	// OSC 633 ; D can carry full TerminalShellExecution context.
	/** Most recent command line and cwd per terminal, until the next `D` event. */
	const InflightExecution = new globalThis.Map<
		number,

		{ commandLine: string; cwd: string }

	>();

	// Terminals for which `interactedWith=true` has been notified. Stock
	// VS Code flips `ITerminalInstance.interactedWith` on OSC 633 ; B
	// (command-input-begins) - the shell tells us the user is typing the
	// next command. We notify Mountain once per terminal and never reset
	// (matches VS Code's "interaction is sticky" semantics).
	/** Terminal ids that have already reported `interactedWith=true`. */
	const InteractedTerminals = new globalThis.Set<number>();

	/** Parse OSC 633 sequences in one terminal data chunk and report them to Mountain; never throws. */
	const NotifyShellOsc = (ID: number, Data: string): void => {
		try {
			const Tauri = TauriInvoke();

			if (typeof Tauri !== "function") return;

			// OSC 633 ; A = prompt start → shell integration is active.
			if (
				!IntegrationActivated.has(ID) &&
				Data.includes("\x1b]633;A\x07")
			) {
				IntegrationActivated.add(ID);

				Tauri("MountainIPCInvoke", {
					method: "localPty:setShellIntegrationActive",
					params: [ID],
				}).catch(() => {});
			}

			// OSC 633 ; P ; cwd=<path> = CWD update.
			OscCwdPattern.lastIndex = 0;

			let Match: RegExpExecArray | null;

			while ((Match = OscCwdPattern.exec(Data)) !== null) {
				const Cwd = decodeURIComponent(Match[1] ?? "");

				if (!Cwd) continue;

				// Stash for the next D-event so it carries the cwd
				// at the time of execution.
				const Inflight = InflightExecution.get(ID) ?? {
					commandLine: "",

					cwd: "",
				};

				Inflight.cwd = Cwd;

				InflightExecution.set(ID, Inflight);

				Tauri("MountainIPCInvoke", {
					method: "localPty:setCwd",
					params: [ID, Cwd],
				}).catch(() => {});
			}

			// OSC 633 ; E ; <commandLine> = the shell tells us exactly
			// which command is about to execute (zsh / bash with the
			// VS Code shell integration script send this right before
			// the C marker). Stash for the start/end events.
			OscCmdLinePattern.lastIndex = 0;

			while ((Match = OscCmdLinePattern.exec(Data)) !== null) {
				const CommandLine = decodeURIComponent(Match[1] ?? "");

				const Inflight = InflightExecution.get(ID) ?? {
					commandLine: "",

					cwd: "",
				};

				Inflight.commandLine = CommandLine;

				InflightExecution.set(ID, Inflight);
			}

			// OSC 633 ; B = command-input-begins. Stock VS Code marks the
			// `ITerminalInstance.interactedWith` flag here - the shell tells
			// us the user is now typing the next command. Notify Mountain
			// once per terminal so `vscode.window.onDidChangeTerminalState`
			// subscribers see `state.isInteractedWith` flip from false to
			// true. Sticky: never re-notify or reset.
			if (
				!InteractedTerminals.has(ID) &&
				Data.includes("\x1b]633;B\x07")
			) {
				InteractedTerminals.add(ID);

				Tauri("MountainIPCInvoke", {
					method: "localPty:setInteracted",
					params: [{ id: ID, interactedWith: true }],
				}).catch(() => {});
			}

			// OSC 633 ; C = command output begins. Fire
			// `terminalShellExecutionStart` so
			// `vscode.window.onDidStartTerminalShellExecution`
			// subscribers see the execution with whatever
			// commandLine/cwd we've captured (often present from
			// OSC 633 ; E which precedes C on integration-aware shells).
			if (Data.includes("\x1b]633;C\x07")) {
				const Inflight = InflightExecution.get(ID) ?? {
					commandLine: "",

					cwd: "",
				};

				Tauri("MountainIPCInvoke", {
					method: "localPty:shellExecutionStart",
					params: [
						{
							commandLine: Inflight.commandLine,
							cwd: Inflight.cwd,
							id: ID,
						},
					],
				}).catch(() => {});
			}

			// OSC 633 ; D[;<exitCode>] = command finished. Fire
			// `terminalShellExecutionEnd` carrying the captured
			// commandLine + cwd + exit code (negative when unknown).
			OscEndPattern.lastIndex = 0;

			while ((Match = OscEndPattern.exec(Data)) !== null) {
				const ExitCode =
					Match[1] !== undefined ? Number.parseInt(Match[1], 10) : -1;

				const Inflight = InflightExecution.get(ID) ?? {
					commandLine: "",

					cwd: "",
				};

				Tauri("MountainIPCInvoke", {
					method: "localPty:shellExecutionEnd",
					params: [
						{
							commandLine: Inflight.commandLine,
							cwd: Inflight.cwd,
							exitCode: Number.isFinite(ExitCode) ? ExitCode : -1,
							id: ID,
						},
					],
				}).catch(() => {});

				// Reset the in-flight snapshot - the next command will
				// re-populate via OSC 633 ; E or arrive directly at C.
				InflightExecution.set(ID, {
					commandLine: "",
					cwd: Inflight.cwd,
				});
			}
		} catch {
			/* swallow - never break terminal data rendering */
		}
	};

	await Register(SkyEvent.TerminalData, (Raw: unknown) => {
		const { id, data } = Raw as { id: number; data?: string };

		if (typeof data === "string" && data.includes("\x1b]633;")) {
			NotifyShellOsc(id, data);
		}

		TerminalDispatch("cel:terminal:data")({ data, id });
	});

	await Register(SkyEvent.TerminalExit, (Raw: unknown) => {
		const { id } = Raw as { id: number };

		TerminalDispatch("cel:terminal:exit")({ id });
	});

	// Hook ITerminalService.onDidChangeActiveInstance so the Cocoon
	// extension host's `vscode.window.activeTerminal` stays accurate when
	// the user switches between terminal tabs in the UI.
	/** Subscribe to active-terminal changes so `localPty:setActive` follows tab switches; swallows every error. */
	const WireActiveTerminalTracking = (): void => {
		try {
			const TerminalSvc = globalThis.__CEL_SERVICES__?.Terminal;

			if (!TerminalSvc?.onDidChangeActiveInstance) {
				return;
			}

			TerminalSvc.onDidChangeActiveInstance((Instance) => {
				const TermID: number | null =
					typeof Instance?.instanceId === "number"
						? Instance.instanceId
						: null;

				try {
					const Tauri = TauriInvoke();

					if (typeof Tauri === "function") {
						Tauri("MountainIPCInvoke", {
							method: "localPty:setActive",
							params: [TermID],
						}).catch(() => {});
					}
				} catch {
					/* swallow - never let tracking break the terminal */
				}
			});
		} catch {
			/* swallow - ITerminalService may not be populated yet */
		}
	};

	if (globalThis.__CEL_SERVICES__?.Terminal) {
		WireActiveTerminalTracking();
	} else {
		window.addEventListener(
			"cel:services-ready",

			() => WireActiveTerminalTracking(),

			{ once: true },
		);
	}

	await Register(
		SkyEvent.WorkSpacesChanged,

		(Raw: unknown) => {
			const { added, removed, folders } = Raw as {
				added?: unknown;

				removed?: unknown;

				folders?: unknown;
			};

			Relay("cel:workspaces:changed", { added, folders, removed });
		},
	);
};
