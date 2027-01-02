/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Type/CelURICtor.ts: stock VS Code `URI` class shape the bridge uses.
 *
 * @module Bridge/Function/InstallSkyBridge/Type/CelURICtor
 */

import type CelURI from "./CelURI.js";

/**
 * Stock VS Code `URI` class shape. Only the methods Sky-side bridges
 * actually invoke are typed; everything else flows through the workbench
 * as opaque. The full class lives at
 * `vs/base/common/uri.js` in the renderer bundle and is exposed on
 * `__CEL_SERVICES__.URI` by `ExposeWorkbenchAccessor`.
 */
export default interface CelURICtor {
	/** Build a `file:` URI for `<path>`. */
	file(path: string): CelURI;

	/** Parse a URI string. */
	parse(value: string, strict?: boolean): CelURI;

	/** Build a URI from its components. */
	from(components: {
		scheme: string;

		authority?: string;

		path?: string;

		query?: string;

		fragment?: string;
	}): CelURI;

	/** Revive a serialized `URIComponents` value. */
	revive(value: unknown): CelURI;
}
