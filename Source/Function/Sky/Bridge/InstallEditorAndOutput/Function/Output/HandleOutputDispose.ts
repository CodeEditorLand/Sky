/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/Output/HandleOutputDispose.ts: handles `sky://output/dispose`: removes the in-memory buffer and disposes the live IOutputService channel.
 *
 * @module Bridge/InstallEditorAndOutput/Function/Output/HandleOutputDispose
 */

import { OutputDisposeDTOCodec } from "@codeeditorland/common/Generated/Contract/CrossLanguage/Output.js";

import type OutputRuntime from "../../Type/OutputRuntime.js";

import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";

/** Handles one `sky://output/dispose` payload. */
export default (Runtime: OutputRuntime, Payload: any): void => {
	const { OutputChannels } = Runtime.Dependencies;

	const Channel = OutputDisposeDTOCodec.decode(Payload).channel;

	if (!Channel) return;

	OutputChannels.delete(Channel);

	Runtime.OutputGate.WhenReady(() => {
		try {
			ReadCelService(CelServiceKey.Output)
				?.getChannel?.(Channel)

				?.dispose?.();
		} catch {
			/* swallow - channel may already be disposed */
		}
	});
};
