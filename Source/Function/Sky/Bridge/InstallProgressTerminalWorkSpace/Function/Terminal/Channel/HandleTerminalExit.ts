/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/Channel/HandleTerminalExit.ts: handles `sky://terminal/exit`: forgets terminal state and disposes a custom-PTY instance.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/Channel/HandleTerminalExit
 */

import { SkyTerminalAdapter } from "../../../../../../../Generated/Bridge/SkyBridgeAdapters/Terminal.js";
import type ProgressTerminalWorkSpaceRuntime from "../../../Type/ProgressTerminalWorkSpaceRuntime.js";
import TerminalDispatch from "../Command/TerminalDispatch.js";
import FindTerminalInstance from "../Instance/FindTerminalInstance.js";
import ForgetTerminalState from "../Instance/ForgetTerminalState.js";

/** Handles `sky://terminal/exit`: forgets terminal state and disposes a custom-PTY instance. */
export default (
	Runtime: ProgressTerminalWorkSpaceRuntime,
	Raw: unknown,
): void => {
	const { id } = Raw as { id: number };

	const NumericID = Number(id);

	const Instance = Number.isFinite(NumericID)
		? FindTerminalInstance(Runtime, NumericID)
		: null;

	if (Number.isFinite(NumericID)) {
		ForgetTerminalState(Runtime, NumericID);
	}

	try {
		// Under native RPC the stock `MainThreadTerminalService` owns the
		// workbench terminal instance lifecycle; Sky keeps the DOM relay
		// and its local bookkeeping but must not dispose the same instance
		// a second time.
		if (
			!SkyTerminalAdapter.NativeExtensionHostOwns() &&
			Instance?.shellLaunchConfig?.customPtyImplementation
		) {
			Runtime.ClosingTerminals.add(NumericID);

			try {
				Instance.dispose?.();
			} finally {
				Runtime.ClosingTerminals.delete(NumericID);
			}
		}
	} catch {
		/* swallow */
	}

	TerminalDispatch("cel:terminal:exit")({ id });
};
