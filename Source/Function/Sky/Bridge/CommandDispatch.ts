/**
 * # Sky/Source/Function/Sky/Bridge/CommandDispatch.ts: typed command dispatch policy over the generated ContributionRegistry rows.
 *
 * @module Bridge/CommandDispatch
 *
 * ## Contract
 *
 * - Consumes the Rest-generated `Element/Sky/Source/Generated/ContributionRegistry.ts`
 *   typed dispatch rows (`ContributionCommandOf(ID)`, `CONTRIBUTION_COMMANDS`):
 *   one row per unique catalog command id carries `ID`, `Side`, `Source`,
 *   `Owner`, `Dispatch`, `Reply`, `Handler_Key`, `Arguments`, `Routed`,
 *   `Capability`, `State` and `Reason`; no hand command list, prefix or
 *   allowlist lives in Sky.
 * - `ResolveCommandRoutePolicy(Command, RendererAvailable, RouteName?, ExtensionHost?)`
 *   derives one typed `CommandRoutePolicy` Container row for a command dispatch
 *   on the active route:
 *   - `RefuseDisabled` when the generated dispatch row is `Disabled` (owner
 *     `Disabled`), carrying the row reason;
 *   - `Discard` only for an explicit generated `Discard` row, carrying its
 *     reason;
 *   - `RefuseNoRenderer` when the generated route/preset policy row marks the
 *     route without a renderer relay sink (`Family=NoRendererSink`), when the
 *     workbench command service is unavailable (`RendererAvailable=false`), or
 *     when an `ExtHost`-owned extension command runs on a route whose
 *     `ExtensionHost` is `None`;
 *   - `Allow` otherwise, including an id with no typed fact row (the stock
 *     renderer owns runtime-generated and ext-host ids 1:1; policy
 *     `StockFallback`).
 * - Every refusal carries its typed `Policy`, `Reason`, route and dispatch row;
 *   consumers record it and never fall through to a silent no-op or a
 *   fabricated success.
 * - Reads the same generated no-sink route policy rows as Cocoon, so both
 *   sides share one policy owner without a duplicate route table.
 *
 * ## Limits
 *
 * - Classification reads typed generated rows only; it does not execute
 *   commands, inspect extension-host internals or invent a fallback for unknown
 *   ids.
 */

import { CreateContainer } from "@codeeditorland/common/Target/Function/Container.js";

import type {
	Container,
	Kind,
	NoFacets,
} from "@codeeditorland/common/Target/Function/Container.js";

import WindRoute from "@codeeditorland/wind/Target/Configuration/Route.js";

import {
	ContributionCommandOf,
	type ContributionCommand,
	type ContributionCommandDispatch,
	type ContributionCommandOwner,
	type ContributionCommandSource,
} from "../../../Generated/ContributionRegistry.js";

import { NoRendererSinkRouteOf } from "./NoRendererSinkRoute.js";

/** Typed outcome of one command dispatch on one route. */
export type CommandRouteOutcome = "Allow" | "Discard" | "RefuseNoRenderer" | "RefuseDisabled";

/** Policy source that decided one command route outcome. */
export type CommandRoutePolicySource =
	| "ContributionDispatch"
	| "StockFallback"
	| "NoRendererSink"
	| "RendererServiceUnavailable"
	| "ExtensionHostUnavailable";

/** Typed body of one command route policy Container row. */
export interface CommandRoutePolicyBody {
	readonly Command: string;

	readonly Route: string;

	readonly Owner: ContributionCommandOwner | "Unknown";

	readonly Dispatch: ContributionCommandDispatch | "Unknown";

	readonly Source: ContributionCommandSource | "Unknown";

	readonly Outcome: CommandRouteOutcome;

	readonly Policy: CommandRoutePolicySource;

	readonly Reason: string;

	readonly DispatchRow: string;
}

export interface CommandRoutePolicyKind extends Kind {
	readonly Body: CommandRoutePolicyBody;

	readonly Name: "CommandRoutePolicy";

	readonly Facets: NoFacets;
}

/** One typed command dispatch route policy row. */
export type CommandRoutePolicy = Container<CommandRoutePolicyKind>;

/** Derives the typed command route policy for one command id on one route. */
export default (
	Command: string,

	RendererAvailable: boolean,

	RouteName: string = WindRoute.Name,

	ExtensionHost: string = WindRoute.ExtensionHost,
): CommandRoutePolicy => {
	const Row: ContributionCommand | undefined = ContributionCommandOf(Command);

	const SinkRow = NoRendererSinkRouteOf(RouteName);

	let Outcome: CommandRouteOutcome = "Allow";

	let Policy: CommandRoutePolicySource = Row === undefined ? "StockFallback" : "ContributionDispatch";

	let Reason = `Sky:CommandRoute:Allow:${RouteName}/${Command}`;

	if (Row && (Row.Dispatch === "Disabled" || Row.Owner === "Disabled")) {
		Outcome = "RefuseDisabled";

		Policy = "ContributionDispatch";

		Reason =
			Row.Reason.length > 0
				? Row.Reason
				: `Sky:CommandRoute:Disabled:${RouteName}/${Command}`;
	} else if (Row && Row.Dispatch === "Discard") {
		Outcome = "Discard";

		Policy = "ContributionDispatch";

		Reason =
			Row.Reason.length > 0
				? Row.Reason
				: `Sky:CommandRoute:Discard:${RouteName}/${Command}`;
	} else if (SinkRow !== undefined) {
		Outcome = "RefuseNoRenderer";

		Policy = "NoRendererSink";

		Reason = `Sky:CommandRoute:NoRendererSink:${RouteName}/${Command}`;
	} else if (Row && Row.Owner === "ExtHost" && ExtensionHost === "None") {
		Outcome = "RefuseDisabled";

		Policy = "ExtensionHostUnavailable";

		Reason = `Sky:CommandRoute:NoExtensionHost:${RouteName}/${Command}`;
	} else if (!RendererAvailable) {
		Outcome = "RefuseNoRenderer";

		Policy = "RendererServiceUnavailable";

		Reason = `Sky:CommandRoute:RendererServiceUnavailable:${RouteName}/${Command}`;
	}

	const Body: CommandRoutePolicyBody = {
		Command,

		Dispatch: Row?.Dispatch ?? "Unknown",

		DispatchRow:
			Row === undefined
				? ""
				: `${Row.ID}|${Row.Owner}|${Row.Dispatch}|${Row.Reply}`,

		Outcome,

		Owner: Row?.Owner ?? "Unknown",

		Policy,

		Reason,

		Route: RouteName,

		Source: Row?.Source ?? "Unknown",
	};

	return CreateContainer<CommandRoutePolicyKind>(
		`CommandRoutePolicy:${RouteName}:${Command}`,

		Body,
	);
};
