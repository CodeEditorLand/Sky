/**
 * # Sky/Source/Function/RestBundle/Type/File.ts: one declared bundle file row.
 *
 * @module Function/RestBundle/Type/File
 */

/** One declared bundle file row. */
export default interface RestBundleFile {

	/** Path relative to the bundle directory, `/`-separated. */
	readonly path: string;

	/** One of `entry`, `chunk`, `css`, `worker`, `wasm`, `nls`, `product`, `asset`, `sourcemap`. */
	readonly kind: string;

	/** Byte length of the file. */
	readonly bytes: number;

	/** Lowercase hex sha256 of the file bytes. */
	readonly sha256: string;
}
