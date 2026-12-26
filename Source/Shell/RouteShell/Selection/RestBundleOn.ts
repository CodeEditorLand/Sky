/**
 * # Sky/Source/Shell/RouteShell/Selection/RestBundleOn.ts: whether a Rest workbench bundle manifest is supplied.
 *
 * @module Shell/RouteShell/Selection/RestBundleOn
 */

/**
 * Whether a Rest workbench bundle manifest is supplied
 * (`LAND_REST_BUNDLE_MANIFEST`). Manifest mode makes the manifest, not
 * `Pack`/`Boot`/`Bundle`, authoritative for the workbench entry.
 */
export default (Env: NodeJS.ProcessEnv = process.env): boolean => {

	return (Env["LAND_REST_BUNDLE_MANIFEST"] ?? "").trim().length > 0;
};
