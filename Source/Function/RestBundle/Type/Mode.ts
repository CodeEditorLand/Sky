/**
 * # Sky/Source/Function/RestBundle/Type/Mode.ts: one manifest serving mode.
 *
 * @module Function/RestBundle/Type/Mode
 */

import type RestBundleModes from "../Value/Modes.js";

/** One manifest serving mode. */
type RestBundleMode = (typeof RestBundleModes)[number];

export type { RestBundleMode as default };
