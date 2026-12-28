/**
 * # Sky/Test/ChannelDispatch.test.ts: SkyChannels rows resolve through the generated DispatchGraph
 *
 * @module Test/ChannelDispatch
 *
 * ## Contract
 *
 * - Every `SkyChannels` row resolves to a generated `SkyEvent/` DispatchGraph
 *   row, except the two explicit test-only diagnostics channels.
 * - Every generated `SkyEvent/` DispatchGraph row is present in `SkyChannels`.
 * - The DispatchGraph row carries the channel wire as its `Method`.
 */

import { describe, expect, it } from "vitest";

import {
	HasSkyChannelDispatchRow,
	MissingSkyChannelDispatchRows,
	SkyChannelDispatchRows,
} from "../Source/Function/Sky/Bridge/ChannelDispatch.js";

import { SkyChannels } from "../Source/Function/Generated/SkyChannels.js";

describe("SkyChannels DispatchGraph consumption", () => {
	it("resolves every SkyChannels row to a generated dispatch row", () => {
		expect(MissingSkyChannelDispatchRows()).toEqual([]);
	});

	it("covers every generated SkyEvent dispatch row", () => {
		const Names = new Set(SkyChannels.map((Row) => Row.Name));

		for (const Wire of SkyChannelDispatchRows.keys()) {
			expect(Names.has(Wire), Wire).toBe(true);
		}
	});

	it("keys every SkyEvent dispatch row by its channel wire", () => {
		for (const [Wire, Row] of SkyChannelDispatchRows) {
			expect(Row.Key).toBe(`SkyEvent/${Wire}`);

			expect(Row.Method).toBe(Wire);

			expect(HasSkyChannelDispatchRow(Wire)).toBe(true);
		}
	});

	it("keeps the two test-only diagnostics channels explicit", () => {
		expect(
			HasSkyChannelDispatchRow("sky://test/emit-failure-diagnostics"),
		).toBe(true);

		expect(
			HasSkyChannelDispatchRow("sky://test/emit-success-diagnostics"),
		).toBe(true);

		expect(HasSkyChannelDispatchRow("sky://missing/channel")).toBe(false);
	});
});
