/**
 * # Sky/Source/Shell/RouteShell/Derive/ValidateShellRow.ts: validates a shell row against Wind's route invariants.
 *
 * @module Shell/RouteShell/Derive/ValidateShellRow
 */

import { ValidateRoute } from "@codeeditorland/wind/Target/Configuration/Route.js";

import { RouteCatalog } from "@codeeditorland/wind/Target/Configuration/RouteCatalog.js";

import type { RouteRow } from "../Value/ShellTable.js";

/** Whether a shell row's route shape validates against Wind's route invariants. */
export default (Row: RouteRow): string[] => {
	const Entry = RouteCatalog[Row.Body.RouteID];

	if (Entry === undefined)
		return [`RouteShell: unknown RouteID ${Row.Body.RouteID}`];

	const Axes = {
		Hosts: "Single",

		Offline: false,

		Windows: "Single",

		Workspace: "Single",

		...(Entry.Body.Axes ?? {}),
	} as const;

	return ValidateRoute({ ...Entry.Body.Shape, Axes });
};
