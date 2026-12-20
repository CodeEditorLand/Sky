/**
 * # Element/Sky/Source/Function/Sky/Bridge/InstallFanOut.ts: generic fan-out installer for `sky://*` channels that map to a `cel:<prefix>:<action>` DOM CustomEvent.
 *
 * ## Contract
 *
 * - `InstallFanOut({ Register, Channels, Tracking }) -> Promise<void>`: registers every channel in `Channels`; each payload is re-dispatched as a DOM CustomEvent named `ChannelToDOMEvent(<Channel>)`.
 * - `ChannelToDOMEvent(<Channel>) -> string`: replaces the `sky://` prefix with `cel:` and every `/` with `:`.
 * - MUST wrap dispatch and the dispatch log separately: a dispatch failure is reported to the console and skips the log; a log failure is swallowed after the event has fired.
 *
 * ## Limits
 *
 * - Channel names come from Wind's `SkyEvent` table, the TypeScript mirror of Mountain's Rust enum; this installer adds no channel of its own.
 * - The tracking log runs only when the injected `Tracking` is active; a missing consumer is reported, not filtered.
 */
import { Relay } from "./Relay.js";

/** The payload handler this installer registers. */
type Handler = (Payload: any) => void;

/** Consumer-presence tracking injected by the bridge. */
type Tracking = {

	/** Whether any listener subscribed to `<DOMEvent>`. */
	HasConsumer: (DOMEvent: string) => boolean;

	/** Record one dispatch line. */
	Log: (DOMEvent: string, HasConsumer: boolean) => void;
};

/** Map `sky://a/b` to `cel:a:b`. */
const ChannelToDOMEvent = (Channel: string): string =>
	Channel.replace(/^sky:\/\//, "cel:").replace(/\//g, ":");

/** Register one fan-out listener per channel. */
export default async (Dependencies: {
	Register: (Channel: string, Handler: Handler) => Promise<void>;

	Channels: readonly string[];

	Tracking: Tracking;
}): Promise<void> => {
	const { Register, Channels, Tracking } = Dependencies;

	for (const Channel of Channels) {
		await Register(Channel, (Payload: any) => {
			let DOMEvent = "";

			try {
				DOMEvent = ChannelToDOMEvent(Channel);

				Relay(DOMEvent, Payload);
			} catch (DispatchError) {
				// One console diagnostic; no RPC is made from this path.
				try {
					console.warn(
						`[SkyBridge] FanOut dispatch failed for ${Channel}:`,

						DispatchError,
					);
				} catch {
					/* swallow - console may be replaced */
				}

				return;
			}

			try {
				Tracking.Log(DOMEvent, Tracking.HasConsumer(DOMEvent));
			} catch {
				/* dispatch-log failure must not propagate; the event
				 * itself already fired above */
			}
		});
	}
};
