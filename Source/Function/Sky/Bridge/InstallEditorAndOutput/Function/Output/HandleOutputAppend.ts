/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/Output/HandleOutputAppend.ts: handles `sky://output/append`: appends to the in-memory buffer and forwards to IOutputService.getChannel(channel).append(text).
 *
 * @module Bridge/InstallEditorAndOutput/Function/Output/HandleOutputAppend
 */

import { OutputAppendDTOCodec } from "@codeeditorland/common/Generated/Contract/CrossLanguage/Output.js";
import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import type OutputRuntime from "../../Type/OutputRuntime.js";

import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";

// Re-route through the real `IOutputService` exposed on
// `__CEL_SERVICES__.Output` (Accessor.ts). Calling
// `Output.getChannel(id).append(text)` is the only path that
// actually paints into the Output panel; the previous
// `__CEL_WORKBENCH__.logger.log()` call wrote to the workbench's
// *diagnostic* logger (a separate console sink) and never reached
// the panel. We keep the in-memory `OutputChannels` map populated
// as a fallback snapshot for any bridge that reads it directly,
// and swallow errors so an extension that races channel creation
// can't crash the bridge.
/** Handles one `sky://output/append` payload. */
export default (Runtime: OutputRuntime, Payload: any): void => {
	const { GetOrCreateChannel } = Runtime.Dependencies;

	const Decoded = OutputAppendDTOCodec.decode(Payload);

	const Channel = Decoded.channel;

	const Text = Decoded.value;

	GetOrCreateChannel(Channel).push(Text);

	Runtime.OutputGate.WhenReady(() => {
		try {
			ReadCelService(CelServiceKey.Output)
				?.getChannel?.(Channel)

				?.append?.(Text);
		} catch {
			/* swallow - never throw out of an append; the in-memory
			   snapshot above keeps the bridge consistent */
		}
	});

	RecordDiagnostic(
		DiagnosticEvent.BridgeServiceCallFailed,

		`[SkyBridge] output/append channel=${Channel} len=${Text.length}`,

		{
			Source: "InstallEditorAndOutput.ts:2418",
			Tag: "output",
		},
	);
};
