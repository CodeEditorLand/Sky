/**
 * # Sky/Source/Shell/RouteShell/Type/Variant.ts: union of the shell variant names.
 *
 * @module Shell/RouteShell/Type/Variant
 */

import type Variants from "../Value/Variants.js";

/** Union of the shell variant names. */
type Variant = (typeof Variants)[number];

export type { Variant as default };
