/**
 * # Sky/Source/Shell/RouteShell/Selection/PagesFor.ts: page variants a build emits.
 *
 * @module Shell/RouteShell/Selection/PagesFor
 */

import { ReadEnvironment } from "@codeeditorland/common/Generated/EnvironmentRegistry/Reader.js";

import { ResolveRoute } from "@codeeditorland/wind/Target/Configuration/Route.js";

import ShellForRoute from "../Derive/ShellForRoute.js";

import type Variant from "../Type/Variant.js";

import ShellTable from "../Value/ShellTable.js";

import Variants from "../Value/Variants.js";

import Active from "./Active.js";

import Canonical from "./Canonical.js";

import RestBundleOn from "./RestBundleOn.js";

/**
 * Page variants a build emits: the selected variant (plus every bundled page
 * with `Boot=true`), or the pages of the Wind `LandRoute` (shell page,
 * `Mountain/WebviewHost` for Tauri routes, and the matching bundled page when
 * `Boot=true` and `Pack` lists it).
 */
export default (Env: NodeJS.ProcessEnv = ReadEnvironment()): Variant[] => {
	const Boot = Env["Boot"] === "true";

	const Bundled = RestBundleOn(Env)
		? []
		: Variants.filter((Each) => ShellTable[Each].Body.Boot);

	const Explicit = (Env["Variant"] ?? "").trim();

	if (Explicit) {
		const Selected = Canonical(Explicit);

		return Boot
			? [Selected, ...Bundled.filter((Each) => Each !== Selected)]
			: [Selected];
	}

	const LandRoute = (Env["LandRoute"] ?? "").trim();

	if (LandRoute) {
		const Base = ShellForRoute(ResolveRoute({ LandRoute }));

		const Pages: Variant[] = [Base];

		if (Base === "Mountain") Pages.push("Mountain/WebviewHost");

		if (Boot) {
			for (const Each of Bundled) {
				if (!Pages.includes(Each)) Pages.push(Each);
			}
		}

		return Pages;
	}

	const Selected = Active(Env);

	return Boot
		? [Selected, ...Bundled.filter((Each) => Each !== Selected)]
		: [Selected];
};
