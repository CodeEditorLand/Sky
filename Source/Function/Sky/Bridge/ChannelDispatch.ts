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
 *   SkyEvent descriptor row or a generated `SkyEvent` wire (the descriptor rows
 *   derive from that enum, so a wire present in the mirror always has a row
 *   after `Maintain Codegen Transport`).
 * - `MissingSkyChannelDispatchRows()` lists `SkyChannels` rows without a
 *   generated descriptor row; the expected result is empty.
 *
 * ## Limits
 *
 * - Reads the generated rows only; it does not scan emit or listener sites.
 * - The test-only diagnostics channels are explicit because they have no
 *   `SkyEvent` variant to derive a dispatch row from.
 */

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";
import {
	SurfaceDescriptorRows,
	type SurfaceDescriptor,
} from "@codeeditorland/wind/Target/Transport/Generated/SurfaceDescriptor.js";

import { SkyChannels } from "../../Generated/SkyChannels.js";

/** Every generated `SkyEvent` wire from the Wind mirror. */
const SkyEventWires: ReadonlySet<string> = new Set(
	Object.values(SkyEvent as Record<string, string>),
);

/** Every generated SkyEvent descriptor row keyed by its channel wire. */
export const SkyChannelDispatchRows = new Map<string, SurfaceDescriptor>(
	SurfaceDescriptorRows.filter(
		(Row) =>
			Row.Body.Family === "SkyEvent" && Row.Body.Shape === "SkyEvent",
	).map((Row) => [Row.Body.Member, Row] as const),
);

/** Whether a SkyChannels row has a generated dispatch row. */
export const HasSkyChannelDispatchRow = (Channel: string): boolean =>
	SkyChannelDispatchRows.has(Channel) || SkyEventWires.has(Channel);

/** SkyChannels rows that have no generated SkyEvent descriptor row. */
export const MissingSkyChannelDispatchRows = (): string[] =>
	SkyChannels.map((Row) => Row.Name).filter(
		(Name) => !HasSkyChannelDispatchRow(Name),
	);
