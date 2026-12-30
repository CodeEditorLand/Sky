/**
 * # Sky/Source/Shell/RouteShell/Value/BundledPages.ts: bundled pack names mapped onto bundled shell pages.
 *
 * @module Shell/RouteShell/Value/BundledPages
 */

import type PackName from "../Type/PackName.js";

import type Variant from "../Type/Variant.js";

/** Bundled pack names preserved as a mapping onto bundled shell pages. */
const BundledPages: Readonly<Record<PackName, Variant>> = {

	browser: "Bundled/Browser",

	electron: "Bundled/Electron",

	sessions: "Bundled/Sessions",

	workbench: "Bundled/Workbench",
};

export default BundledPages;
