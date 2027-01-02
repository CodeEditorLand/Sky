/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Value/DOMMirrorChannels.ts: DOM mirror channels projected from the Common Descriptor DOMMirrorChannels view.
 *
 * @module Bridge/Function/InstallSkyBridge/Value/DOMMirrorChannels
 */

import { DescriptorDOMMirrorChannels } from "../../../SurfaceDescriptorBridge.js";

/**
 * DOM mirrors from the Common Descriptor `DomMirrorChannels` selector via the
 * generated Wind `SkyEvent.ts` export; the 8 wires, their order and the
 * `cel:*` DOM event names have one Common owner.
 */
const DOMMirrorChannels: Readonly<Record<string, string>> =
	DescriptorDOMMirrorChannels();

export default DOMMirrorChannels;
