/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/Output/HandleOutputHide.ts: handles `sky://output/hide`: closes the Output view when the hidden channel is active and visible, then relays cel:output:hide.
 *
 * @module Bridge/InstallEditorAndOutput/Function/Output/HandleOutputHide
 */

import { OutputHideDTOCodec } from "@codeeditorland/common/Generated/Contract/CrossLanguage/Output.js";

import { ReadCelService } from "../../../Services.Registry.js";

import { Relay } from "../../../Relay.js";

// `outputChannel.hide()` -> Mountain `output:hide` -> `sky://output/hide`.
// Upstream `MainThreadOutputService.$close` closes the Output view when
// the hidden channel is the active one; mirror that against the exposed
// `IOutputService` and `IViewsService`. The DOM relay stays as the
// observable fallback when either service is unavailable.
/** Handles one `sky://output/hide` payload. */
export default (Payload: any): void => {
	const Channel = OutputHideDTOCodec.decode(Payload).channel;

	try {
		const Services: any = ReadCelService();

		const ActiveID = String(
			Services?.Output?.getActiveChannel?.()?.id ?? "",
		);

		const ViewID = "workbench.panel.output";

		if (
			Channel &&
			ActiveID === Channel &&
			Services?.Views?.isViewVisible?.(ViewID) === true &&
			typeof Services?.Views?.closeView === "function"
		) {
			Services.Views.closeView(ViewID);
		}
	} catch {
		/* swallow - fall through to the DOM relay */
	}

	Relay("cel:output:hide", Payload);
};
