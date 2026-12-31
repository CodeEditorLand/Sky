/**
 * # Element/Sky/Source/Function/Sky/Bridge/InstallFanOut.ts: generic fan-out installer for `sky://*` channels that map to a `cel:<prefix>:<action>` DOM CustomEvent.
 *
 * ## Contract
 *
 * - `InstallFanOut({ Register, Channels, Tracking }) -> Promise<void>`: registers every channel in `Channels`; each payload is re-dispatched as a DOM CustomEvent named `ChannelToDOMEvent(<Channel>)`.
 * - Beside the DOM relay, channels with a live workbench target are handled: `sky://theme/change` calls `__CEL_SERVICES__.WorkbenchTheme.setColorTheme(<themeID>)` (falling back to `Theme`), and `sky://output/reveal` calls `__CEL_SERVICES__.Output.showChannel(channel, preserveFocus)` when visible and `hideChannel(channel)` when `visible === false` (falling back to `OutputService`); a hidden channel with no `hideChannel` closes `workbench.panel.output` through `Views.closeView` when that channel is active.
 * - `ChannelToDOMEvent(<Channel>) -> string`: replaces the `sky://` prefix with `cel:` and every `/` with `:`.
 * - MUST wrap dispatch and the dispatch log separately: a dispatch failure is reported to the console and skips the log; a log failure is swallowed after the event has fired.
 *
 * ## Limits
 *
 * - Channel names are passed by `InstallSkyBridge` from the generated SurfaceDescriptor SkyEvent rows (unclaimed descriptor channels); this installer adds no channel of its own.
 * - The tracking log runs only when the injected `Tracking` is active; a missing consumer is reported, not filtered.
 */
import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";
import { CelServiceKey, ReadCelServiceValue } from "../../../../../../Services.Registry.js";

import { Relay } from "./Relay.js";

import { CelServiceKey, ReadCelService } from "./Services.Registry.js";

import { DescriptorDOMEvent } from "./SurfaceDescriptorBridge.js";

/** The payload handler this installer registers. */
type Handler = (Payload: any) => void;

/** Consumer-presence tracking injected by the bridge. */
type Tracking = {
	/** Whether any listener subscribed to `<DOMEvent>`. */
	HasConsumer: (DOMEvent: string) => boolean;

	/** Record one dispatch line. */
	Log: (DOMEvent: string, HasConsumer: boolean) => void;
};

/** Descriptor-derived DOM event name for `sky://a/b` (`cel:a:b`). */
const ChannelToDOMEvent = DescriptorDOMEvent;

/** Workbench-side handling for fan-out channels that have a live target. */
const WorkbenchHandlers: Readonly<Record<string, (Payload: any) => void>> = {
	[SkyEvent.ThemeChange]: (Payload: any): void => {
		try {
			const ThemeID = String(Payload?.themeID ?? Payload?.theme ?? "");

			if (!ThemeID) return;

			const Theme =
				ReadCelServiceValue<any>(CelServiceKey.WorkbenchTheme) ??
				ReadCelServiceValue<any>(CelServiceKey.Theme);

			if (typeof Theme?.setColorTheme !== "function") return;

			const Result = Theme.setColorTheme(ThemeID);

			if (Result && typeof Result.catch === "function") {
				Result.catch(() => {});
			}
		} catch {
			/* theme service may not be exposed yet */
		}
	},

	[SkyEvent.OutputReveal]: (Payload: any): void => {
		try {
			const Channel = String(Payload?.channel ?? Payload?.id ?? "");

			if (!Channel) return;

			const Output =
				ReadCelServiceValue<any>(CelServiceKey.Output) ??
				ReadCelServiceValue<any>(CelServiceKey.OutputService);

			if (!Output) return;

			if (Payload?.visible === false) {
				if (typeof Output.hideChannel === "function") {
					Output.hideChannel(Channel);
				} else {
					const Active =
						typeof Output.getActiveChannel === "function"
							? Output.getActiveChannel()
							: undefined;

					if (
						(!Active || Active?.id === Channel) &&
						typeof ReadCelServiceValue<any>(CelServiceKey.Views)
							?.closeView === "function"
					) {
						const Result = ReadCelServiceValue<any>(CelServiceKey.Views).closeView("workbench.panel.output");

						if (Result && typeof Result.catch === "function") {
							Result.catch(() => {});
						}
					}
				}

				return;
			}

			if (typeof Output.showChannel !== "function") return;

			const Result = Output.showChannel(
				Channel,

				Payload?.preserveFocus === true,
			);

			if (Result && typeof Result.catch === "function") {
				Result.catch(() => {});
			}
		} catch {
			/* output service may not be exposed yet */
		}
	},
};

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

			try {
				WorkbenchHandlers[Channel]?.(Payload);
			} catch {
				/* workbench handler failure must not break the fan-out */
			}
		});
	}
};
