/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/Channel/HandleTerminalPropertyChanged.ts: handles `sky://terminal/property-changed`: resolves cwd requests, renames extension terminals and relays the change.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/Channel/HandleTerminalPropertyChanged
 */

import { SkyTerminalAdapter } from "../../../../../../../Generated/Bridge/SkyBridgeAdapters/Terminal.js";
import { Relay } from "../../../../Relay.js";
import type ProgressTerminalWorkSpaceRuntime from "../../../Type/ProgressTerminalWorkSpaceRuntime.js";
import ResolvePendingCWD from "../ChildProcess/ResolvePendingCWD.js";
import FindTerminalInstance from "../Instance/FindTerminalInstance.js";

/** Handles `sky://terminal/property-changed`: resolves cwd requests, renames extension terminals and relays the change. */
export default (
	Runtime: ProgressTerminalWorkSpaceRuntime,
	Raw: unknown,
): void => {
	try {
		const { id, property } = Raw as {
			id?: number;

			property?: { type?: string; value?: unknown };
		};

		const NumericID = Number(id);

		if (!Number.isFinite(NumericID) || !property) return;

		if (property.type === "cwd") {
			ResolvePendingCWD(
				Runtime.PendingCWDResolvers,

				NumericID,

				typeof property.value === "string" ? property.value : "",
			);
		} else if (property.type === "initialCwd") {
			ResolvePendingCWD(
				Runtime.PendingInitialCWDResolvers,

				NumericID,

				typeof property.value === "string" ? property.value : "",
			);
		} else if (
			property.type === "title" &&
			typeof property.value === "string" &&
			!SkyTerminalAdapter.NativeExtensionHostOwns()
		) {
			FindTerminalInstance(Runtime, NumericID)?.rename?.(property.value);
		}
	} catch {
		/* swallow */
	}

	Relay("cel:terminal:property-changed", Raw);
};
