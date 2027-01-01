/**
 * # Sky/Source/Shell/RouteShell/Internal/Row.ts: decodes one generated ShellTable Container row into a ShellRow.
 *
 * @module Shell/RouteShell/Internal/Row
 */

import { RouteCatalog } from "@codeeditorland/wind/Target/Configuration/RouteCatalog.js";

import type ShellRow from "../Type/ShellRow.js";

import type { RouteRow } from "../Value/ShellTable.js";

/** Decode one canonical ShellTable Container row; `Shape` resolves through Wind's RouteCatalog. */
export default (Row: RouteRow): ShellRow => {
	const Entry = RouteCatalog[Row.Body.RouteID];

	if (Entry === undefined) {
		throw new Error(
			`RouteShell: unknown Wind route id "${Row.Body.RouteID}" for ${Row.Body.Variant}`,
		);
	}

	return {
		Boot: Row.Body.Boot,

		...(Row.Body.PackName === undefined
			? {}
			: { PackName: Row.Body.PackName }),

		Page: Row.Body.Page,

		RouteID: Row.Body.RouteID,

		Routes: Row.Body.Routes,

		Shape: Entry.Body.Shape,

		Variant: Row.Body.Variant,
	};
};
