/**
 * # Sky/Test/CommandDispatch.test.ts: behavior tests for the typed command dispatch and no-sink route policy consumer.
 *
 * @module Test/CommandDispatch
 *
 * ## Contract
 *
 * - `CONTRIBUTION_COMMANDS` and `ContributionCommandOf` from the generated
 *   `ContributionRegistry.ts` projection are the typed command dispatch owner:
 *   one row per unique command id, sorted by id, and the binary-search lookup
 *   returns the same row.
 * - `ResolveCommandRoutePolicy` refuses a command on a generated route/preset
 *   no-sink policy row (`Family=NoRendererSink`) with `RefuseNoRenderer` and the
 *   typed `NoRendererSink` reason, refuses when the workbench command service is
 *   unavailable, keeps the stock renderer fallback for an id without a typed
 *   dispatch row, and refuses generated `Disabled`/`Discard` rows with their
 *   typed reason.
 * - `HasNoRendererSinkPolicy` reads the generated no-sink route policy rows for
 *   the active route and a renderer-sink route such as R3.
 * - `MUST` fail on any violation; no silent no-op is accepted.
 *
 * ## Limits
 *
 * - Reads the generated TS projections only; it does not load the workbench or
 *   execute commands.
 */

import { describe, expect, it } from "vitest";

import ResolveCommandRoutePolicy from "../Source/Function/Sky/Bridge/CommandDispatch.js";
import {
	HasNoRendererSinkPolicy,
	NoRendererSinkRouteRows,
} from "../Source/Function/Sky/Bridge/NoRendererSinkRoute.js";
import {
	CONTRIBUTION_COMMAND_COUNT,
	CONTRIBUTION_COMMANDS,
	ContributionCommandOf,
} from "../Source/Generated/ContributionRegistry.js";

describe("Sky command dispatch route policy", () => {
	it("consumes the generated command dispatch rows by id", () => {
		expect(CONTRIBUTION_COMMAND_COUNT).toBe(CONTRIBUTION_COMMANDS.length);

		let Previous = "";

		for (const Row of CONTRIBUTION_COMMANDS) {
			expect(Row.ID > Previous).toBe(true);

			expect(ContributionCommandOf(Row.ID)).toBe(Row);

			Previous = Row.ID;
		}

		expect(
			ContributionCommandOf("workbench.action.files.save"),
		).toBeDefined();
	});

	it("refuses a command on a generated no-sink route with the typed route policy", () => {
		expect(NoRendererSinkRouteRows.length).toBeGreaterThan(0);

		expect(HasNoRendererSinkPolicy("R3")).toBe(false);

		expect(HasNoRendererSinkPolicy("R23")).toBe(true);

		const Policy = ResolveCommandRoutePolicy(
			"workbench.action.files.save",

			true,

			"R23",
		);

		expect(Policy.Body.Outcome).toBe("RefuseNoRenderer");

		expect(Policy.Body.Policy).toBe("NoRendererSink");

		expect(Policy.Body.Route).toBe("R23");

		expect(Policy.Body.Reason).toBe(
			"Sky:CommandRoute:NoRendererSink:R23/workbench.action.files.save",
		);
	});

	it("keeps the stock renderer fallback and refuses an unavailable workbench command service", () => {
		const Fallback = ResolveCommandRoutePolicy(
			"land.test.runtimeGenerated.command",

			true,

			"R3",
		);

		expect(Fallback.Body.Outcome).toBe("Allow");

		expect(Fallback.Body.Policy).toBe("StockFallback");

		const NoService = ResolveCommandRoutePolicy(
			"workbench.action.files.save",

			false,

			"R3",
		);

		expect(NoService.Body.Outcome).toBe("RefuseNoRenderer");

		expect(NoService.Body.Policy).toBe("RendererServiceUnavailable");
	});

	it("refuses generated Disabled and Discard rows with their typed reason", () => {
		const Disabled = CONTRIBUTION_COMMANDS.find(
			(Row) => Row.Dispatch === "Disabled",
		);

		if (Disabled) {
			const Policy = ResolveCommandRoutePolicy(Disabled.ID, true, "R3");

			expect(Policy.Body.Outcome).toBe("RefuseDisabled");

			expect(Policy.Body.Reason).toBe(Disabled.Reason);
		}

		const Discard = CONTRIBUTION_COMMANDS.find(
			(Row) => Row.Dispatch === "Discard",
		);

		if (Discard) {
			const Policy = ResolveCommandRoutePolicy(Discard.ID, true, "R3");

			expect(Policy.Body.Outcome).toBe("Discard");
		}
	});
});
