/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Function/Channels/HandleNativeOpenExternal.ts: opens an external URL and relays `cel:native:openExternal`.
 *
 * @module Bridge/Function/InstallSkyBridge/Function/Channels/HandleNativeOpenExternal
 */

import Relay from "../../../../Relay/Function/Relay.js";

/** Opens an external URL and relays `cel:native:openExternal`. */
const HandleNativeOpenExternal = (Payload: any): void => {
	const url = Payload?.url;

	if (url) window.open(url, "_blank", "noopener,noreferrer");

	try {
		Relay("cel:native:openExternal", Payload);
	} catch {
		/* DOM mirror is best-effort */
	}
};

export default HandleNativeOpenExternal;
