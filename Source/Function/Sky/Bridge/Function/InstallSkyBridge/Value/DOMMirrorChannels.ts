/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Value/DOMMirrorChannels.ts: DOM mirror channels derived from the generated SurfaceDescriptor rows.
 *
 * @module Bridge/Function/InstallSkyBridge/Value/DOMMirrorChannels
 */

import { DescriptorDOMMirrorChannels } from "../../../SurfaceDescriptorBridge.js";

/**
 * DOM mirrors derived from the generated SurfaceDescriptor rows; the mirror
 * event name comes from the descriptor wire by convention.
 */
const DOMMirrorChannels: Readonly<Record<string, string>> =
	DescriptorDOMMirrorChannels();

export default DOMMirrorChannels;
