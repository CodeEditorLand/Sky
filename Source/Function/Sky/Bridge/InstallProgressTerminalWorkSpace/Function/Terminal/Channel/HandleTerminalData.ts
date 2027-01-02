/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/Channel/HandleTerminalData.ts: handles `sky://terminal/data`: shell integration, execution output, custom-PTY writes and the DOM relay.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/Channel/HandleTerminalData
 */

import type ProgressTerminalWorkSpaceRuntime from "../../../Type/ProgressTerminalWorkSpaceRuntime.js";

import { SkyTerminalAdapter } from "../../../../../../../Generated/Bridge/SkyBridgeAdapters/Terminal.js";

import TerminalDispatch from "../Command/TerminalDispatch.js";

import MergeOSC633 from "../../ShellIntegration/MergeOSC633.js";

import NotifyShellOSC from "../../ShellIntegration/NotifyShellOSC.js";

import CocoonNotify from "../../Bridge/CocoonNotify.js";

import FindTerminalInstance from "../Instance/FindTerminalInstance.js";

import QueuePendingOutput from "../Output/QueuePendingOutput.js";

import AppendEarlyOutput from "../Output/AppendEarlyOutput.js";

/** Handles `sky://terminal/data`: shell integration, execution output, custom-PTY writes and the DOM relay. */
export default (Runtime: ProgressTerminalWorkSpaceRuntime, Raw: unknown): void => {
	const { id, data } = Raw as { id: number; data?: string };

	if (SkyTerminalAdapter.NativeExtensionHostOwns()) {
		// Keep the DOM diagnostic relay; the stock terminal owns output
		// painting and shell-integration reverse callbacks.
		TerminalDispatch("cel:terminal:data")({ data, id });

		return;
	}

	const NumericID = Number(id);

	if (
		typeof data === "string" &&
		(data.includes("\x1b]633;") || Runtime.PendingOSC633.has(NumericID))
	) {
		const Combined = MergeOSC633(Runtime, NumericID, data);

		if (Combined.includes("\x1b]633;")) {
			NotifyShellOSC(Runtime, NumericID, Combined);
		}
	}

	// Shell execution output (OSC 633 C..D) feeds
	// `TerminalShellExecution.read()` through `$shellExecutionData`.
	if (
		typeof data === "string" &&
		Number.isFinite(NumericID) &&
		Runtime.ActiveExecutions.has(NumericID)
	) {
		CocoonNotify("$shellExecutionData", { data, id: NumericID });
	}

	// A custom-PTY extension terminal is not in `LocalTerminalBackend._ptys`,
	// so the localPty channel event cannot paint it; write the bytes to the
	// instance's xterm directly, buffering until `xterm.raw` exists.
	try {
		const Instance = FindTerminalInstance(Runtime, NumericID);

		if (
			(Instance !== null
				? Instance.shellLaunchConfig?.customPtyImplementation !==
					undefined
				: Runtime.ExtensionPTYIDs.has(NumericID)) &&
			typeof data === "string"
		) {
			const Raw = Instance?.xterm?.raw;

			// Preserve chunk order: if older output is still buffered, queue
			// this chunk behind it and let the flush write both in order.
			if (
				typeof Raw?.write === "function" &&
				!Runtime.PendingOutput.has(NumericID)
			) {
				Raw.write(data);
			} else {
				QueuePendingOutput(Runtime, NumericID, data);
			}
		} else if (Instance === null && typeof data === "string") {
			// The terminal may be an extension PTY whose
			// `sky://terminal/create` has not reached Sky yet; keep a
			// bounded copy until the create announces it.
			AppendEarlyOutput(Runtime, NumericID, data);
		} else if (Instance !== null) {
			Runtime.EarlyOutput.delete(NumericID);
		}
	} catch {
		/* swallow */
	}

	TerminalDispatch("cel:terminal:data")({ data, id });
};
