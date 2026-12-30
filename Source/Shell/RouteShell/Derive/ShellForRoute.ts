/**
 * # Sky/Source/Shell/RouteShell/Derive/ShellForRoute.ts: maps a Wind route to its Sky shell.
 *
 * @module Shell/RouteShell/Derive/ShellForRoute
 */

import {
	ResolveRoute,
	type Route,
} from "@codeeditorland/wind/Target/Configuration/Route.js";

import type Variant from "../Type/Variant.js";

/** Sky shell for a Wind route (or route id). */
export default (Input: Route | string): Variant => {

	const Route =
		typeof Input === "string" ? ResolveRoute({ LandRoute: Input }) : Input;

	if (Route.Shell === "Node") return "Node";

	if (Route.Shell === "Electron") return "Electron";

	if (Route.Shell === "Tauri") return "Mountain";

	return Route.Workbench === "Sky" ? "BrowserProxy" : "Browser";
};
