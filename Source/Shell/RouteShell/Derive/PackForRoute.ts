/**
 * # Sky/Source/Shell/RouteShell/Derive/PackForRoute.ts: derives pack names from a Wind route record.
 *
 * @module Shell/RouteShell/Derive/PackForRoute
 */

import {
	ResolveRoute,
	type Route,
} from "@codeeditorland/wind/Target/Configuration/Route.js";

import type PackName from "../Type/PackName.js";

/**
 * Pack names derived from a Wind route record when `Pack` is not set:
 * `electron` for Electron shells, `browser` for Browser+Bundled, `workbench`
 * for Tauri+Bundled, otherwise none.
 */
export default (Input: Route | string): PackName[] => {

	const Route =
		typeof Input === "string" ? ResolveRoute({ LandRoute: Input }) : Input;

	if (Route.Shell === "Electron") return ["electron"];

	if (Route.Shell === "Browser" && Route.Workbench === "Bundled") {
		return ["browser"];
	}

	if (
		Route.Shell === "Tauri" &&
		(Route.Workbench === "Bundled" || Route.Workbench === "Embedded")
	) {
		return ["workbench"];
	}

	return [];
};
