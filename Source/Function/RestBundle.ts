/**
 * # Sky/Source/Function/RestBundle.ts: thin router over the Rest-owned bundle manifest projection and Sky shell helpers.
 *
 * @module Sky/RestBundle
 *
 * ## Contract
 *
 * - The manifest schema, vocabularies, types and validator are owned by the Rest bundle owner (`Element/Rest/Configuration/Source/Bundle/Manifest/Schema.rs`) and consumed from the generated Common projection `@codeeditorland/common/Generated/RestBundle.js`; no Sky duplicate schema/validator exists.
 * - `ReadRestBundleManifest(Env?) -> RestBundleManifest | null` (from `RestBundle/Function/ReadRestBundle.ts`): shell reader; returns `null` when `LAND_REST_BUNDLE_MANIFEST` is unset, otherwise reads the manifest file, decodes it through Common Boundary and validates it with the generated `ValidateRestBundleManifest`; a missing/unreadable/invalid manifest throws a `[Sky/RestBundle]` message.
 * - `ReadRestBundle(Env?) -> RestBundleState | null`: cached manifest state `{ Manifest, Runtime, ManifestPath }`.
 * - `RestBundleRuntime(Manifest, ManifestPath) -> RestBundleRuntimeInfo`: in `bundled` mode Sky mounts the copied files at `/RestBundle/<variant>/` and rebases every runtime URL under `manifest.base`; in `modules` mode URLs are unchanged.
 * - `CopyRestBundle(State, TargetDir) -> void`: verifies every declared file (exists, `bytes`, `sha256`) and writes it to `<TargetDir>/RestBundle/<variant>/<path>`; no-op in `modules` mode.
 * - `MUST` be build-time only: it imports `node:fs`, `node:crypto` and `node:path` and is never imported by client-side scripts.
 *
 * ## Limits
 *
 * - Does not verify that the workbench makes no undeclared requests at runtime; the generated validator checks the manifest document shape and `CopyRestBundle` checks the declared files.
 */

export {
	RestBundleFileKinds,
	RestBundleModes,
	RestBundleSchema,
	RestBundleVariants,
	ValidateRestBundleManifest,
} from "@codeeditorland/common/Generated/RestBundle.js";

export type {
	RestBundleFile,
	RestBundleManifest,
	RestBundleMode,
	RestBundleRuntimeDeclaration,
	RestBundleVariant,
} from "@codeeditorland/common/Generated/RestBundle.js";

export type {
	RestBundleRuntimeInfo,
	RestBundleState,
} from "./RestBundle/Type.js";

export {
	CopyRestBundle,
	ReadRestBundle,
	ReadRestBundleManifest,
	RestBundleManifestPath,
	RestBundleRuntime,
} from "./RestBundle/Function.js";
