/**
 * # Sky/Source/Shell/RouteShell/Internal/Row.ts: builds one `ShellRow` from a Wind route id.
 *
 * @module Shell/RouteShell/Internal/Row
 */

import { RouteCatalog } from "@codeeditorland/wind/Target/Configuration/RouteCatalog.js";

import type PackName from "../Type/PackName.js";

import type ShellRow from "../Type/ShellRow.js";

import type Variant from "../Type/Variant.js";

/** Build one shell row and verify the Wind route id exists. */
export default (
	Variant: Variant,

	Page: string,

	RouteID: string,

	Routes: readonly string[],

	Extra: { readonly Boot?: boolean; readonly PackName?: PackName } = {},
): ShellRow => {

	const Entry = RouteCatalog[RouteID];

	if (Entry === undefined) {
		throw new Error(
			`RouteShell: unknown Wind route id "${RouteID}" for ${Variant}`,
		);
	}

	return {
		Boot: Extra.Boot ?? false,

		...(Extra.PackName === undefined ? {} : { PackName: Extra.PackName }),

		Page,

		RouteID,

		Routes,

		Shape: Entry.Shape,

		Variant,
	};
};
