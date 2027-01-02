/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/Output/HandleOutputClear.ts: handles `sky://output/clear`: empties the in-memory buffer and calls IOutputService.getChannel(channel).clear().
 *
 * @module Bridge/InstallEditorAndOutput/Function/Output/HandleOutputClear
 */

import { OutputClearDTOCodec } from "@codeeditorland/common/Generated/Contract/CrossLanguage/Output.js";

import type OutputRuntime from "../../Type/OutputRuntime.js";

import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";

/** Handles one `sky://output/clear` payload. */
export default (Runtime: OutputRuntime, Payload: any): void => {
	const { OutputChannels } = Runtime.Dependencies;

	const Channel = OutputClearDTOCodec.decode(Payload).channel;

	if (!Channel) return;

	OutputChannels.set(Channel, []);

	Runtime.OutputGate.WhenReady(() => {
		try {
			ReadCelService(CelServiceKey.Output)
				?.getChannel?.(Channel)

				?.clear?.();
		} catch {
			/* swallow */
		}
	});
};
