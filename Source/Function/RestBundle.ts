/**
 * # Sky/Source/Function/RestBundle.ts: thin router over the build-time reader and verifier for the Rest workbench bundle manifest.
 *
 * @module Sky/RestBundle
 *
 * ## Contract
 *
 * - `ReadRestBundle(Env?) -> RestBundleState | null` (from
 *   `RestBundle/Function/ReadRestBundle.ts`): returns `null` when
 *   `LAND_REST_BUNDLE_MANIFEST` is unset (modules mode); otherwise reads,
 *   parses and validates the manifest and returns `{ Manifest, Runtime,
 *   ManifestPath }`. A missing/unreadable/invalid manifest throws with a
 *   `[Sky/RestBundle]` message; there is no silent fallback to modules mode.
 * - `ValidateRestBundleManifest(Value, Path) -> RestBundleManifest` (from
 *   `RestBundle/Function/ValidateRestBundleManifest.ts`): requires
 *   `schema === "land.rest.bundle.v1"`, `mode` in `bundled|modules`, `variant`
 *   in `electron|browser|sessions|workbench`, an absolute `base` ending in
 *   `/`, a relative `entry` without `..`, a `files` array of relative
 *   `path`/`kind`/`bytes`/lowercase-hex `sha256` rows, and `runtime.
 *   vscodeFileRoot`; in `bundled` mode `files` must be non-empty, `entry` must
 *   be listed, and `vscodeFileRoot` must be under `base` (the bundle mount;
 *   Rest emits the normalised request base as the root).
 * - `RestBundleRuntime(Manifest, Path) -> RestBundleRuntimeInfo` (from
 *   `RestBundle/Function/RestBundleRuntime.ts`): in `bundled` mode Sky mounts
 *   the copied files at `/RestBundle/<variant>/` and rebases every runtime URL
 *   that was under `manifest.base` to that mount; in `modules` mode the
 *   manifest URLs are used unchanged.
 * - `CopyRestBundle(State, TargetDir) -> void` (from
 *   `RestBundle/Function/CopyRestBundle.ts`): verifies every declared file
 *   (exists, `bytes`, `sha256`) and writes it to
 *   `<TargetDir>/RestBundle/<variant>/<path>`; throws on any mismatch. A no-op
 *   in `modules` mode.
 * - `MUST` be build-time only: it imports `node:fs`, `node:crypto` and
 *   `node:path` and is never imported by client-side scripts.
 *
 * ## Limits
 *
 * - Does not verify that the workbench makes no undeclared requests at
 *   runtime; only the manifest rows are checked.
 * - Does not cache across processes; one build process reads the manifest
 *   once per manifest path.
 */

export {
	RestBundleModes,
	RestBundleSchema,
	RestBundleVariants,
} from "./RestBundle/Value.js";

export type {
	RestBundleFile,
	RestBundleManifest,
	RestBundleMode,
	RestBundleRuntimeDeclaration,
	RestBundleRuntimeInfo,
	RestBundleState,
	RestBundleVariant,
} from "./RestBundle/Type.js";

export {
	CopyRestBundle,
	ReadRestBundle,
	ReadRestBundleManifest,
	RestBundleManifestPath,
	RestBundleRuntime,
	ValidateRestBundleManifest,
} from "./RestBundle/Function.js";
