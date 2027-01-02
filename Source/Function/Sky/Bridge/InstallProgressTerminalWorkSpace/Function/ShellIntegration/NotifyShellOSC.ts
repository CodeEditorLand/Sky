/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/ShellIntegration/NotifyShellOSC.ts: parses OSC 633 sequences in one terminal data chunk and reports them to Mountain; never throws.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/ShellIntegration/NotifyShellOSC
 */

import type ProgressTerminalWorkSpaceRuntime from "../../Type/ProgressTerminalWorkSpaceRuntime.js";

import OSCCWDPattern from "../../Value/OSC/OSCCWDPattern.js";

import OSCEndPattern from "../../Value/OSC/OSCEndPattern.js";

import OSCCmdLinePattern from "../../Value/OSC/OSCCmdLinePattern.js";

import OSCEnvJSONPattern from "../../Value/OSC/OSCEnvJSONPattern.js";

import OSCEnvEntryPattern from "../../Value/OSC/OSCEnvEntryPattern.js";

import OSCEnvStartPattern from "../../Value/OSC/OSCEnvStartPattern.js";

import OSCEnvEndPattern from "../../Value/OSC/OSCEnvEndPattern.js";

import UnescapeOSC633 from "./UnescapeOSC633.js";

import IsTrustedNonce from "./IsTrustedNonce.js";

import InvokeMountainWithRetry from "../Bridge/InvokeMountainWithRetry.js";

import CocoonNotify from "../Bridge/CocoonNotify.js";

/** Parse OSC 633 sequences in one terminal data chunk and report them to Mountain; never throws. */
export default (Runtime: ProgressTerminalWorkSpaceRuntime, ID: number, Data: string): void => {
	try {
		// OSC 633 ; A = prompt start → shell integration is active.
		if (
			!Runtime.IntegrationActivated.has(ID) &&
			Data.includes("\x1b]633;A\x07")
		) {
			Runtime.IntegrationActivated.add(ID);

			void InvokeMountainWithRetry(
				"localPty:setShellIntegrationActive",

				[ID],
			);
		}

		// OSC 633 ; P ; Cwd=<path>[;<nonce>] = CWD update.
		OSCCWDPattern.lastIndex = 0;

		let Match: RegExpExecArray | null;

		while ((Match = OSCCWDPattern.exec(Data)) !== null) {
			const CWD = UnescapeOSC633(Match[1] ?? "");

			if (!CWD) continue;

			// Stash for the next D-event so it carries the cwd
			// at the time of execution.
			const Inflight = Runtime.InflightExecution.get(ID) ?? {
				commandLine: "",

				cwd: "",
			};

			Inflight.cwd = CWD;

			Runtime.InflightExecution.set(ID, Inflight);

			void InvokeMountainWithRetry("localPty:setCwd", [ID, CWD]);
		}

		// OSC 633 ; E ; <commandLine> = the shell tells us exactly
		// which command is about to execute (zsh / bash with the
		// VS Code shell integration script send this right before
		// the C marker). Stash for the start/end events.
		OSCCmdLinePattern.lastIndex = 0;

		while ((Match = OSCCmdLinePattern.exec(Data)) !== null) {
			const CommandLine = UnescapeOSC633(Match[1] ?? "");

			const Inflight = Runtime.InflightExecution.get(ID) ?? {
				commandLine: "",

				cwd: "",
			};

			Inflight.commandLine = CommandLine;

			Runtime.InflightExecution.set(ID, Inflight);
		}

		// OSC 633 ; B = command-input-begins. Stock VS Code marks the
		// `ITerminalInstance.interactedWith` flag here - the shell tells
		// us the user is now typing the next command. Notify Mountain
		// once per terminal so `vscode.window.onDidChangeTerminalState`
		// subscribers see `state.isInteractedWith` flip from false to
		// true. Sticky: never re-notify or reset.
		if (
			!Runtime.InteractedTerminals.has(ID) &&
			Data.includes("\x1b]633;B\x07")
		) {
			Runtime.InteractedTerminals.add(ID);

			void InvokeMountainWithRetry("localPty:setInteracted", [
				{ id: ID, interactedWith: true },
			]);
		}

		// OSC 633 ; C = command output begins. Fire
		// `terminalShellExecutionStart` so
		// `vscode.window.onDidStartTerminalShellExecution`
		// subscribers see the execution with whatever
		// commandLine/cwd we've captured (often present from
		// OSC 633 ; E which precedes C on integration-aware shells).
		if (Data.includes("\x1b]633;C\x07")) {
			Runtime.ActiveExecutions.add(ID);

			const Inflight = Runtime.InflightExecution.get(ID) ?? {
				commandLine: "",

				cwd: "",
			};

			void InvokeMountainWithRetry("localPty:shellExecutionStart", [
				{
					commandLine: Inflight.commandLine,
					cwd: Inflight.cwd,
					id: ID,
				},
			]);
		}

		// OSC 633 ; D[;<exitCode>] = command finished. Fire
		// `terminalShellExecutionEnd` carrying the captured
		// commandLine + cwd + exit code (negative when unknown).
		OSCEndPattern.lastIndex = 0;

		while ((Match = OSCEndPattern.exec(Data)) !== null) {
			const ExitCode =
				Match[1] !== undefined ? Number.parseInt(Match[1], 10) : -1;

			Runtime.ActiveExecutions.delete(ID);

			const Inflight = Runtime.InflightExecution.get(ID) ?? {
				commandLine: "",

				cwd: "",
			};

			void InvokeMountainWithRetry("localPty:shellExecutionEnd", [
				{
					commandLine: Inflight.commandLine,
					cwd: Inflight.cwd,
					exitCode: Number.isFinite(ExitCode) ? ExitCode : -1,
					id: ID,
				},
			]);

			// Reset the in-flight snapshot - the next command will
			// re-populate via OSC 633 ; E or arrive directly at C.
			Runtime.InflightExecution.set(ID, {
				commandLine: "",
				cwd: Inflight.cwd,
			});
		}

		// OSC 633 ; EnvJSON ; <escaped json> ; <nonce> = full environment
		// snapshot (PowerShell). Forwarded to Cocoon as `$shellEnvChange`.
		OSCEnvJSONPattern.lastIndex = 0;

		while ((Match = OSCEnvJSONPattern.exec(Data)) !== null) {
			try {
				const Parsed = JSON.parse(UnescapeOSC633(Match[1] ?? ""));

				if (
					Parsed &&
					typeof Parsed === "object" &&
					!Array.isArray(Parsed)
				) {
					const Keys = Object.keys(Parsed);

					const Values = Keys.map((Key) =>
						String(
							(Parsed as Record<string, unknown>)[Key] ?? "",
						),
					);

					if (Keys.length > 0) {
						CocoonNotify("$shellEnvChange", {
							id: ID,
							isTrusted: IsTrustedNonce(Runtime, ID, Match[2]),
							shellEnvKeys: Keys,
							shellEnvValues: Values,
						});
					}
				}
			} catch {
				/* ignore malformed EnvJSON */
			}
		}

		// OSC 633 ; EnvSingleStart ; <clear> ; <nonce>.
		OSCEnvStartPattern.lastIndex = 0;

		while ((Match = OSCEnvStartPattern.exec(Data)) !== null) {
			if ((Match[1] ?? "0") !== "0") Runtime.PendingShellEnv.delete(ID);

			Runtime.PendingShellEnvTrusted.set(
				ID,

				IsTrustedNonce(Runtime, ID, Match[2]),
			);
		}

		// OSC 633 ; EnvSingleEntry ; <key> ; <value> ; <nonce>.
		OSCEnvEntryPattern.lastIndex = 0;

		while ((Match = OSCEnvEntryPattern.exec(Data)) !== null) {
			const Pending =
				Runtime.PendingShellEnv.get(ID) ??
				new globalThis.Map<string, string>();

			Pending.set(
				UnescapeOSC633(Match[1] ?? ""),

				UnescapeOSC633(Match[2] ?? ""),
			);

			Runtime.PendingShellEnv.set(ID, Pending);

			Runtime.PendingShellEnvTrusted.set(
				ID,

				(Runtime.PendingShellEnvTrusted.get(ID) ?? true) &&
					IsTrustedNonce(Runtime, ID, Match[3]),
			);
		}

		// OSC 633 ; EnvSingleEnd ; <nonce> = flush the accumulated env.
		const EndMatch = OSCEnvEndPattern.exec(Data);

		if (EndMatch) {
			const Pending = Runtime.PendingShellEnv.get(ID);

			Runtime.PendingShellEnv.delete(ID);

			const BatchTrusted = Runtime.PendingShellEnvTrusted.get(ID) ?? true;

			Runtime.PendingShellEnvTrusted.delete(ID);

			if (Pending && Pending.size > 0) {
				const Keys = [...Pending.keys()];

				const Values = Keys.map((Key) => Pending.get(Key) ?? "");

				CocoonNotify("$shellEnvChange", {
					id: ID,
					isTrusted:
						IsTrustedNonce(Runtime, ID, EndMatch[1]) && BatchTrusted,
					shellEnvKeys: Keys,
					shellEnvValues: Values,
				});
			}
		}
	} catch {
		/* swallow - never break terminal data rendering */
	}
};
