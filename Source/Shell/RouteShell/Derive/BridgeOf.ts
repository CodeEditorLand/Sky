/**
 * # Sky/Source/Shell/RouteShell/Derive/BridgeOf.ts: renderer bridge of a shell's representative Wind route.
 *
 * @module Shell/RouteShell/Derive/BridgeOf
 */

import {
	RendererPlan,
	ResolveRoute,
} from "@codeeditorland/wind/Target/Configuration/Route.js";

import type Variant from "../Type/Variant.js";

import ShellTable from "../Value/ShellTable.js";

/** Renderer bridge of a shell's representative Wind route (from `RendererPlan`). */
export default (Variant: Variant): string => {
	return RendererPlan(
		ResolveRoute({ LandRoute: ShellTable[Variant].Body.RouteID }),
	).Bridge;
};
