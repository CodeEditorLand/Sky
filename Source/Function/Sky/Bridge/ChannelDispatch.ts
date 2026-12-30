/**
 * # Sky/Source/Function/Sky/Bridge/ChannelDispatch.ts: SurfaceDescriptor-backed lookup for the SkyChannels mirror
 *
 * @module Sky/Bridge/ChannelDispatch
 *
 * ## Contract
 *
 * - `SkyChannelDispatchRows` maps every `SkyEvent` family SurfaceDescriptor
 *   row's `Member` wire to its generated row.
 * - `HasSkyChannelDispatchRow(Channel)` is true when the wire is a generated
 *   SkyEvent descriptor row or one of the two test-only diagnostics channels
 *   that are emitted through dynamic helpers and therefore have no `SkyEvent`
 *   variant.
 * - `MissingSkyChannelDispatchRows()` lists `SkyChannels` rows without a
 *   generated descriptor row; the expected result is empty.
 *
 * ## Limits
 *
 * - Reads the generated rows only; it does not scan emit or listener sites.
 * - The test-only diagnostics channels are explicit because they have no
 *   `SkyEvent` variant to derive a dispatch row from.
 */

import { SurfaceDescriptorRows } from "@codeeditorland/wind/Target/Transport/Generated/SurfaceDescriptor.js";

import { SkyChannels } from "../../Generated/SkyChannels.js";

/** Sky channels emitted through dynamic helpers with no `SkyEvent` variant. */
const NonDispatchChannels: ReadonlySet<string> = new Set([
	"sky://test/emit-failure-diagnostics",

	"sky://test/emit-success-diagnostics",
]);

/** Every generated SkyEvent descriptor row keyed by its channel wire. */
export const SkyChannelDispatchRows = new Map(
	SurfaceDescriptorRows.filter(
		(Row) => Row.Family === "SkyEvent" && Row.Shape === "SkyEvent",
	).map((Row) => [Row.Member, Row] as const),
);

/** Whether a SkyChannels row has a generated dispatch row. */
export const HasSkyChannelDispatchRow = (Channel: string): boolean =>
	SkyChannelDispatchRows.has(Channel) || NonDispatchChannels.has(Channel);

/** SkyChannels rows that have no generated DispatchGraph row. */
export const MissingSkyChannelDispatchRows = (): string[] =>
	SkyChannels.map((Row) => Row.Name).filter(
		(Name) => !HasSkyChannelDispatchRow(Name),
	);
