/**
 * # Sky/Source/Function/Sky/Bridge/ChannelDispatch.ts: DispatchGraph-backed lookup for the SkyChannels mirror
 *
 * @module Sky/Bridge/ChannelDispatch
 *
 * ## Contract
 *
 * - `SkyChannelDispatchRows` maps every `SkyEvent/` dispatch row's `Method`
 *   wire to its generated `DispatchGraph` row.
 * - `HasSkyChannelDispatchRow(Channel)` is true when the wire is a generated
 *   `SkyEvent/` row or one of the two test-only diagnostics channels that are
 *   emitted through dynamic helpers and therefore have no `SkyEvent` variant.
 * - `MissingSkyChannelDispatchRows()` lists `SkyChannels` rows without a
 *   generated dispatch row; the expected result is empty.
 *
 * ## Limits
 *
 * - Reads the generated rows only; it does not scan emit or listener sites.
 * - The test-only diagnostics channels are explicit because they have no
 *   `SkyEvent` variant to derive a dispatch row from.
 */

import { DispatchGraph } from "@codeeditorland/wind/Target/Transport/Generated/DispatchGraph.js";

import { SkyChannels } from "../../Generated/SkyChannels.js";

/** Sky channels emitted through dynamic helpers with no `SkyEvent` variant. */
const NonDispatchChannels: ReadonlySet<string> = new Set([
	"sky://test/emit-failure-diagnostics",

	"sky://test/emit-success-diagnostics",
]);

/** Every generated `SkyEvent/` dispatch row keyed by its channel wire. */
export const SkyChannelDispatchRows = new Map(
	DispatchGraph.filter((Row) => Row.Key.startsWith("SkyEvent/")).map(
		(Row) => [Row.Method, Row] as const,
	),
);

/** Whether a SkyChannels row has a generated dispatch row. */
export const HasSkyChannelDispatchRow = (Channel: string): boolean =>
	SkyChannelDispatchRows.has(Channel) || NonDispatchChannels.has(Channel);

/** SkyChannels rows that have no generated DispatchGraph row. */
export const MissingSkyChannelDispatchRows = (): string[] =>
	SkyChannels.map((Row) => Row.Name).filter(
		(Name) => !HasSkyChannelDispatchRow(Name),
	);
