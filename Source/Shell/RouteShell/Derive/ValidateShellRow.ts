/**
 * # Sky/Source/Shell/RouteShell/Derive/ValidateShellRow.ts: validates a shell row against Wind's route invariants.
 *
 * @module Shell/RouteShell/Derive/ValidateShellRow
 */

import { ValidateRoute } from "@codeeditorland/wind/Target/Configuration/Route.js";

import { RouteCatalog } from "@codeeditorland/wind/Target/Configuration/RouteCatalog.js";

import type ShellRow from "../Type/ShellRow.js";

/** Whether a shell row's shape validates against Wind's route invariants. */
export default (Row: ShellRow): string[] => {

	const Entry = RouteCatalog[Row.RouteID];

	if (Entry === undefined)

		return [`RouteShell: unknown RouteID ${Row.RouteID}`];

	const Axes = {
		Hosts: "Single",

		Offline: false,

		Windows: "Single",

		Workspace: "Single",

		...(Entry.Axes ?? {}),
	} as const;

	return ValidateRoute({ ...Row.Shape, Axes });
};
