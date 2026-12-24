/**
 * # Sky/Source/Function/RestBundle/Type/Variant.ts: one workbench variant name.
 *
 * @module Function/RestBundle/Type/Variant
 */

import type RestBundleVariants from "../Value/Variants.js";

/** One workbench variant name. */
type RestBundleVariant = (typeof RestBundleVariants)[number];

export type { RestBundleVariant as default };
