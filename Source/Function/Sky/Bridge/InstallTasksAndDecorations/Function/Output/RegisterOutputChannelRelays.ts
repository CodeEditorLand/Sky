/**
 * # Sky/Source/Function/Sky/Bridge/InstallTasksAndDecorations/Function/Output/RegisterOutputChannelRelays.ts: registers the six `sky://output-channel/<Action>` relays.
 *
 * @module Bridge/InstallTasksAndDecorations/Function/Output/RegisterOutputChannelRelays
 */

import { SimpleRelay, type Handler } from "../../../Relay.js";

import OutputChannelActions from "../../Value/OutputChannelActions.js";

/** Register the six `sky://output-channel/<Action>` to `cel:output-channel:<Action>` relays. */
const RegisterOutputChannelRelays = async (
	Register: (Channel: string, Handler: Handler) => Promise<void>,
): Promise<void> => {
	// Output-channel lifecycle (6 actions). These are forward-compatible
	// listeners with no Mountain emitter (see Limits); the live hide path is
	// `sky://output/hide` in InstallEditorAndOutput.ts.
	for (const Action of OutputChannelActions) {
		await Register(
			`sky://output-channel/${Action}`,

			SimpleRelay(`cel:output-channel:${Action}`),
		);
	}

	// Webview message, post-message and dispose channels are owned by
	// `InstallWebView.ts` (which posts into the parked workbench webview and
	// dispatches the `cel:webview:*` DOM mirrors). Do not register them here:
	// `Bridge.ts` installs `InstallWebView` first, so a duplicate would be
	// skipped by the first-owner-wins guard.
};

export default RegisterOutputChannelRelays;
