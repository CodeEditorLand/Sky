/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/DataChannel/RelayDataChannelSend.ts: relays the `cel:data-channel:send` DOM event to Cocoon as a data-channel message.
 *
 * @module Bridge/InstallEditorOperations/Function/DataChannel/RelayDataChannelSend
 */

import type EditorOperationsRuntime from "../../Type/EditorOperationsRuntime.js";

import NotifyCocoon from "../Bridge/NotifyCocoon.js";

export default (Runtime: EditorOperationsRuntime): void => {
	if (typeof window !== "undefined" && window.addEventListener) {
		window.addEventListener("cel:data-channel:send", (Event: any) => {
			const Detail = Event?.detail ?? {};

			const ChannelID = String(
				Detail?.channelId ?? Detail?.channel ?? "",
			);

			if (!ChannelID) return;

			NotifyCocoon(Runtime, "ExtHostDataChannels$onDidReceiveData", {
				channelId: ChannelID,
				data: Detail?.data,
			});
		});
	}
};
