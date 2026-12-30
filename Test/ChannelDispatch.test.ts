/**
 * # Sky/Test/ChannelDispatch.test.ts: SkyChannels rows resolve through the generated SurfaceDescriptor
 *
 * @module Test/ChannelDispatch
 *
 * ## Contract
 *
 * - Every `SkyChannels` row resolves to a generated `SkyEvent` family
 *   SurfaceDescriptor row, except the two explicit test-only diagnostics
 *   channels.
 * - Every generated SkyEvent descriptor row is present in `SkyChannels`.
 * - The descriptor row carries the channel wire as its `Member`.
 */

import { describe, expect, it } from "vitest";

import { SkyChannels } from "../Source/Function/Generated/SkyChannels.js";

import {
	HasSkyChannelDispatchRow,
	MissingSkyChannelDispatchRows,
	SkyChannelDispatchRows,
} from "../Source/Function/Sky/Bridge/ChannelDispatch.js";

describe("SkyChannels SurfaceDescriptor consumption", () => {
	it("resolves every SkyChannels row to a generated descriptor row", () => {
		expect(MissingSkyChannelDispatchRows()).toEqual([]);
	});

	it("covers every generated SkyEvent descriptor row", () => {
		const Names = new Set(SkyChannels.map((Row) => Row.Name));

		for (const Wire of SkyChannelDispatchRows.keys()) {
			expect(Names.has(Wire), Wire).toBe(true);
		}
	});

	it("keys every SkyEvent descriptor row by its channel wire", () => {
		for (const [Wire, Row] of SkyChannelDispatchRows) {
			expect(Row.Shape).toBe("SkyEvent");

			expect(Row.Family).toBe("SkyEvent");

			expect(Row.Member).toBe(Wire);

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
