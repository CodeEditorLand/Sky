/**
 * # Sky/Source/Function/Sky/Bridge/NoRendererSinkRoute.ts: generated route and preset no-renderer-sink policy rows for the Sky bridge.
 *
 * @module Bridge/NoRendererSinkRoute
 *
 * ## Contract
 *
 * - Consumes the Maintain-generated
 *   `Element/Wind/Source/Transport/Generated/SurfaceDescriptor.ts` rows emitted
 *   from `Common::Surface::Policy::NoSink_Routes`
 *   (`Kind=WorkbenchService`, `Pattern=Command`, `Shape=Capability`,
 *   `Family=NoRendererSink`, `Member=NoRendererSink:<Route>`,
 *   `Owner=StockRenderer`, `ReplyPolicy=RefuseNoRenderer`,
 *   `EffectPolicy=Disabled`, `Implementation=Disabled`).
 * - `NoRendererSinkRouteRows` is every generated route/preset policy row,
 *   `NoRendererSinkRouteOf(Route)` returns the row for one route, preset or
 *   alias name, and `HasNoRendererSinkPolicy(Route)` is the typed predicate
 *   over the same rows; `WindRoute.Name` is the default route.
 * - No hand route table, shell check, workbench check or extension-host check
 *   lives in Sky: the generated policy rows are the single route owner shared
 *   with Cocoon.
 *
 * ## Limits
 *
 * - Reads generated rows only; it does not probe runtime sink attachment.
 */

import WindRoute from "@codeeditorland/wind/Target/Configuration/Route.js";
import {
	SurfaceDescriptorRows,
	type SurfaceDescriptor,
} from "@codeeditorland/wind/Target/Transport/Generated/SurfaceDescriptor.js";

/** Generated route/preset no-renderer-sink policy rows (`Common::Surface::Policy::NoSink_Routes`). */
export const NoRendererSinkRouteRows: readonly SurfaceDescriptor[] =
	SurfaceDescriptorRows.filter(
		(Row) =>
			Row.Body.Kind === "WorkbenchService" &&
			Row.Body.Pattern === "Command" &&
			Row.Body.Shape === "Capability" &&
			Row.Body.Family === "NoRendererSink",
	);

const MemberPrefix = "NoRendererSink:";

/** Route, preset or alias name of one generated no-sink policy row. */
export const NoRendererSinkRouteNameOf = (Row: SurfaceDescriptor): string =>
	Row.Body.Member.startsWith(MemberPrefix)
		? Row.Body.Member.slice(MemberPrefix.length)
		: Row.Body.Member;

const NoRendererSinkRoutes: ReadonlyMap<string, SurfaceDescriptor> = new Map<string, SurfaceDescriptor>(
	NoRendererSinkRouteRows.map(
		(Row) => [NoRendererSinkRouteNameOf(Row), Row] as const,
	),
);

/** Generated no-sink route policy row for one route, preset or alias name. */
export const NoRendererSinkRouteOf = (
	Route: string,
): SurfaceDescriptor | undefined => NoRendererSinkRoutes.get(Route);

/** Whether the generated route/preset policy marks the route without a renderer relay sink. */
export const HasNoRendererSinkPolicy = (
	Route: string = WindRoute.Name,
): boolean => NoRendererSinkRoutes.has(Route);
