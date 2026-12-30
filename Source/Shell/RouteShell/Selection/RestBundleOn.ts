/**
 * # Sky/Source/Shell/RouteShell/Selection/RestBundleOn.ts: whether a Rest workbench bundle manifest is supplied.
 *
 * @module Shell/RouteShell/Selection/RestBundleOn
 */

import { ReadEnvironment } from "@codeeditorland/common/Generated/EnvironmentRegistry/Reader.js";

/**
 * Whether a Rest workbench bundle manifest is supplied
 * (`LAND_REST_BUNDLE_MANIFEST`). Manifest mode makes the manifest, not
 * `Pack`/`Boot`/`Bundle`, authoritative for the workbench entry.
 */
export default (Env: NodeJS.ProcessEnv = ReadEnvironment()): boolean => {

	return (Env["LAND_REST_BUNDLE_MANIFEST"] ?? "").trim().length > 0;
};
