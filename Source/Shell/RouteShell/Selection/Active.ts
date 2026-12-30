/**
 * # Sky/Source/Shell/RouteShell/Selection/Active.ts: resolves the active shell variant.
 *
 * @module Shell/RouteShell/Selection/Active
 */

import { ReadEnvironment } from "@codeeditorland/common/Generated/EnvironmentRegistry/Reader.js";

import { ResolveRoute } from "@codeeditorland/wind/Target/Configuration/Route.js";

import ShellForRoute from "../Derive/ShellForRoute.js";

import type Variant from "../Type/Variant.js";

import Canonical from "./Canonical.js";

/**
 * Resolve the active shell variant: `Variant` env (canonical name/alias), else
 * Wind `LandRoute` (route id or preset), else `Mountain`/`Electron`/
 * `BrowserProxy` profile flags, else `Browser`.
 */
export default (Env: NodeJS.ProcessEnv = ReadEnvironment()): Variant => {

	const Explicit = (Env["Variant"] ?? "").trim();

	if (Explicit) return Canonical(Explicit);

	const LandRoute = (Env["LandRoute"] ?? "").trim();

	if (LandRoute) return ShellForRoute(ResolveRoute({ LandRoute }));

	if (Env["Mountain"] === "true") return "Mountain";

	if (Env["Electron"] === "true") return "Electron";

	if (Env["BrowserProxy"] === "true") return "BrowserProxy";

	return "Browser";
};
