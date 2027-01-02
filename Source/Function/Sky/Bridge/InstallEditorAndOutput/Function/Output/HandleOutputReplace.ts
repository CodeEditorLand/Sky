/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/Output/HandleOutputReplace.ts: handles `sky://output/replace`: replaces the in-memory buffer and calls IOutputService.getChannel(channel).replace(text).
 *
 * @module Bridge/InstallEditorAndOutput/Function/Output/HandleOutputReplace
 */

import { OutputReplaceDTOCodec } from "@codeeditorland/common/Generated/Contract/CrossLanguage/Output.js";

import type OutputRuntime from "../../Type/OutputRuntime.js";

import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";

// `outputChannel.replace(value)` is atomic in upstream VS Code:
// clear + append rendered as one paint. We mirror that by calling
// `IOutputChannel.replace()` directly and updating the in-memory
// snapshot in one step.
/** Handles one `sky://output/replace` payload. */
export default (Runtime: OutputRuntime, Payload: any): void => {
	const { OutputChannels } = Runtime.Dependencies;

	const Decoded = OutputReplaceDTOCodec.decode(Payload);

	const Channel = Decoded.channel;

	const Text = Decoded.value;

	if (!Channel) return;

	OutputChannels.set(Channel, [Text]);

	Runtime.OutputGate.WhenReady(() => {
		try {
			ReadCelService(CelServiceKey.Output)
				?.getChannel?.(Channel)

				?.replace?.(Text);
		} catch {
			/* swallow */
		}
	});
};
