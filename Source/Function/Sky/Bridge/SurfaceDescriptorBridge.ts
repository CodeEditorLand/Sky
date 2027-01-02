/**
 * # Sky/Source/Function/Sky/Bridge/SurfaceDescriptorBridge.ts: descriptor-driven bridge registry over the generated SurfaceDescriptor TS projection.
 *
 * @module Bridge/SurfaceDescriptorBridge
 *
 * ## Contract
 *
 * - Consumes the Maintain-generated
 *   `Element/Wind/Source/Transport/Generated/SurfaceDescriptor.ts` Notice
 *   projection: canonical `SurfaceDescriptor` rows (`Container<SurfaceKind>`
 *   carrying `NoticeID` + `Body`, exported as `SurfaceDescriptorRows`).
 * - `SkyEventRows` are the `Kind=Effect`, `Pattern=Event`, `Shape=SkyEvent`
 *   rows; their `Member` is the `sky://` wire.
 * - `MainThreadDescriptorRows` are the `Kind=MainThreadProtocol`,
 *   `Family=MainThreadProtocol` rows; `Owner`, `ReplyPolicy`, `EffectPolicy`,
 *   `Guard` and `Codec` carry the ownership policy. Renderer-reply rows carry
 *   the generated `ReplyPolicy=RefuseNoRenderer` label (the stock renderer owns
 *   the reply and a route with no renderer relay sink gets a typed refusal).
 * - `CreateDescriptorBridge()` owns one install pass: `Register` records a
 *   channel as owned by a dedicated handler, `Claim` reserves a descriptor
 *   channel that is intentionally not registered in this mode (for example the
 *   native debug DAP mirror), and `UnclaimedSkyChannels()` is the descriptor-
 *   derived fan-out set.
 * - `DescriptorDOMEvent(Channel)` derives the `cel:*` DOM mirror name from the
 *   descriptor wire by convention (`sky://` -> `cel:`, `/` -> `:`).
 * - `DescriptorDOMMirrorChannels()` returns the generated Wind `SkyEvent.ts`
 *   `DOMMirrorChannels` export, projected from the single Common Descriptor
 *   `DomMirrorChannels` typed selector (no Sky regex or local wire list).
 * - `ResolveDescriptorReplyDisposition(Surface, Method, RendererAvailable, RouteName?)`
 *   derives `Answer` | `RefuseNoRenderer` | `ForwardMountain` from the
 *   descriptor row's `Owner` and `ReplyPolicy`: a stock-owned
 *   `AwaitRenderer`/`RefuseNoRenderer` row refuses with `RefuseNoRenderer` when
 *   no renderer relay sink is attached or when the generated route/preset
 *   no-sink policy row (`Family=NoRendererSink`) marks the route
 *   (`NoRendererSinkRoute.ts`, `WindRoute.Name` by default); no hand ownership
 *   table is maintained in Sky or Cocoon.
 */

import { DOMMirrorChannels } from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import {
	SurfaceDescriptorRows,
	type SurfaceDescriptor,
} from "@codeeditorland/wind/Target/Transport/Generated/SurfaceDescriptor.js";

import { HasNoRendererSinkPolicy } from "./NoRendererSinkRoute.js";

/** Sky event descriptor rows (Shape=SkyEvent, Kind=Effect, Pattern=Event). */
export const SkyEventRows: readonly SurfaceDescriptor[] =
	SurfaceDescriptorRows.filter(
		(Row) =>
			Row.Body.Kind === "Effect" &&
			Row.Body.Pattern === "Event" &&
			Row.Body.Shape === "SkyEvent" &&
			Row.Body.Member.startsWith("sky://"),
	);

/** Descriptor rows for the derived MainThread protocol members. */
export const MainThreadDescriptorRows: readonly SurfaceDescriptor[] =
	SurfaceDescriptorRows.filter(
		(Row) =>
			Row.Body.Kind === "MainThreadProtocol" &&
			Row.Body.Family === "MainThreadProtocol",
	);

const SkyEventByChannel: ReadonlyMap<string, SurfaceDescriptor> = new Map<string, SurfaceDescriptor>(
	SkyEventRows.map((Row) => [Row.Body.Member, Row] as const),
);

const MainThreadByKey: ReadonlyMap<string, SurfaceDescriptor> = new Map<string, SurfaceDescriptor>(
	MainThreadDescriptorRows.map(
		(Row) => [`${Row.Body.Shape}/${Row.Body.Member}`, Row] as const,
	),
);

/** The descriptor row for one sky:// wire, when generated. */
export const DescriptorForChannel = (
	Channel: string,
): SurfaceDescriptor | undefined => SkyEventByChannel.get(Channel);

/** Validates and returns one sky:// wire that must have a generated descriptor row. */
export const DescriptorChannel = (Channel: string): string => {
	if (!SkyEventByChannel.has(Channel)) {
		throw new Error(
			`Sky channel ${Channel} has no generated SurfaceDescriptor SkyEvent row`,
		);
	}

	return Channel;
};

/** Every generated sky:// wire derived from the descriptor rows. */
export const SkyEventChannels: readonly string[] = SkyEventRows.map(
	(Row) => Row.Body.Member,
);

/** Generated sky:// wires matching one of the prefix filters. */
export const DescriptorChannelsByPrefix = (
	...Prefixes: readonly string[]
): string[] =>
	SkyEventChannels.filter((Channel) =>
		Prefixes.some((Prefix) => Channel.startsWith(Prefix)),
	);

/** Descriptor-derived DOM event name for one sky:// wire. */
export const DescriptorDOMEvent = (Channel: string): string =>
	Channel.replace(/^sky:\/\//, "cel:").replace(/\//g, ":");

/**
 * DOM mirror channels projected from the Common Descriptor
 * `DomMirrorChannels` selector through the generated Wind `SkyEvent.ts`
 * `DOMMirrorChannels` export. The selector owns the 8 mirror wires, their order
 * and the descriptor-wire-to-DOM-event mapping; no Sky regex or local wire list
 * is maintained here.
 */
export const DescriptorDOMMirrorChannels = (): Readonly<
	Record<string, string>
> => ({ ...DOMMirrorChannels });

/** Descriptor-derived reply disposition for one MainThread call. */
export const ResolveDescriptorReplyDisposition = (
	Surface: string | undefined,

	Method: string,

	RendererAvailable: boolean,

	RouteName?: string,
): "Answer" | "RefuseNoRenderer" | "ForwardMountain" => {
	const Shape = Surface?.startsWith("ExtHostRPC/")
		? Surface.slice("ExtHostRPC/".length)
		: Surface;

	const Wire = Method.startsWith("$") ? Method : `$${Method}`;

	if (!Shape) return "ForwardMountain";

	const Row = MainThreadByKey.get(`${Shape}/${Wire}`);

	if (!Row) {
		return Shape.startsWith("MainThread") ? "Answer" : "ForwardMountain";
	}

	if (Row.Body.Owner !== "StockRenderer") return "ForwardMountain";

	if (
		(Row.Body.ReplyPolicy === "AwaitRenderer" ||
			Row.Body.ReplyPolicy === "RefuseNoRenderer") &&
		(!RendererAvailable || HasNoRendererSinkPolicy(RouteName))
	) {
		return "RefuseNoRenderer";
	}

	return "Answer";
};

/** One descriptor-driven install pass: ownership of sky:// channels. */
export interface DescriptorBridge {
	/** Mark a channel as owned by a dedicated handler. */
	MarkRegistered(Channel: string): void;

	/** Reserve a descriptor channel intentionally not registered in this mode. */
	Claim(Channel: string): void;

	/** Descriptor sky:// channels not registered or claimed in this pass. */
	UnclaimedSkyChannels(): string[];

	/** Whether the channel was registered or claimed. */
	HasOwner(Channel: string): boolean;
}

/** Creates the per-install descriptor bridge ownership registry. */
export const CreateDescriptorBridge = (): DescriptorBridge => {
	const Registered = new Set<string>();

	const Claimed = new Set<string>();

	return {
		Claim(Channel: string): void {
			if (SkyEventByChannel.has(Channel)) Claimed.add(Channel);
		},

		HasOwner(Channel: string): boolean {
			return Registered.has(Channel) || Claimed.has(Channel);
		},

		MarkRegistered(Channel: string): void {
			Registered.add(Channel);
		},

		UnclaimedSkyChannels(): string[] {
			return SkyEventChannels.filter(
				(Channel) => !Registered.has(Channel) && !Claimed.has(Channel),
			);
		},
	};
};
