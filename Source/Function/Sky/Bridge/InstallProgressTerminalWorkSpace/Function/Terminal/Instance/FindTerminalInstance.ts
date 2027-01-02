/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/Instance/FindTerminalInstance.ts: finds the live workbench terminal instance for one numeric terminal id.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/Instance/FindTerminalInstance
 */

import {
	CelServiceKey,
	ReadCelService,
} from "../../../../Services.Registry.js";
import type ProgressTerminalWorkSpaceRuntime from "../../../Type/ProgressTerminalWorkSpaceRuntime.js";
import type TerminalInstanceLike from "../../../Type/TerminalInstanceLike.js";
import type TerminalServiceLike from "../../../Type/TerminalServiceLike.js";

/** Finds the live workbench terminal instance for one numeric terminal id. */
export default (
	Runtime: ProgressTerminalWorkSpaceRuntime,
	ID: number,
): TerminalInstanceLike | null => {
	try {
		const Mapped = Runtime.HostInstances.get(ID);

		if (Mapped) return Mapped;

		const TerminalSvc = ReadCelService(CelServiceKey.Terminal) as
			TerminalServiceLike | undefined;

		return (
			(Array.isArray(TerminalSvc?.instances)
				? TerminalSvc.instances
				: []
			).find((Instance) => Instance?.instanceId === ID) ?? null
		);
	} catch {
		return null;
	}
};
