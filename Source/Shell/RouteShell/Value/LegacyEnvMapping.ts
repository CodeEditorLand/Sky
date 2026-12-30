/**
 * # Sky/Source/Shell/RouteShell/Value/LegacyEnvMapping.ts: legacy env flags mapped onto shell variants.
 *
 * @module Shell/RouteShell/Value/LegacyEnvMapping
 */

import type Variant from "../Type/Variant.js";

/** Legacy env flags preserved as a mapping onto shell variants. */
const LegacyEnvMapping: Readonly<Record<string, Variant>> = {

	BrowserProxy: "BrowserProxy",

	Electron: "Electron",

	Mountain: "Mountain",
};

export default LegacyEnvMapping;
