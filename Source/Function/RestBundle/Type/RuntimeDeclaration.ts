/**
 * # Sky/Source/Function/RestBundle/Type/RuntimeDeclaration.ts: runtime URL declarations in the manifest.
 *
 * @module Function/RestBundle/Type/RuntimeDeclaration
 */

/** Runtime URL declarations in the manifest. */
export default interface RestBundleRuntimeDeclaration {

	/** Base URL for the workbench's computed imports; the bundle mount under `base` in bundled mode. */
	readonly vscodeFileRoot: string;

	/** Worker runtime base (`/Worker.js`). */
	readonly workerBase?: string;

	/** NLS runtime asset URL. */
	readonly nls?: string;

	/** Product descriptor URL. */
	readonly product?: string;
}
