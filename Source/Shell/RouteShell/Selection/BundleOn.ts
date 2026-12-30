/**
 * # Sky/Source/Shell/RouteShell/Selection/BundleOn.ts: worker-bundle flag.
 *
 * @module Shell/RouteShell/Selection/BundleOn
 */

import { ReadEnvironment } from "@codeeditorland/common/Generated/EnvironmentRegistry/Reader.js";

/** Worker-bundle flag: `Bundle=true` or `Variant=bundled`. */
export default (Env: NodeJS.ProcessEnv = ReadEnvironment()): boolean => {

	return (
		Env["Bundle"] === "true" ||
		(Env["Variant"] ?? "").trim().toLowerCase() === "bundled"
	);
};
