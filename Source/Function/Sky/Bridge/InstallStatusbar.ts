/**
 * # Element/Sky/Source/Function/Sky/Bridge/InstallStatusbar.ts: renders transient `sky://statusbar/*-message` payloads through the workbench `IStatusbarService`.
 *
 * ## Contract
 *
 * - `InstallStatusbar({ Register, GetServices }) -> Promise<{ SetOrUpdateEntry }>`: owns only `sky://statusbar/set-message` and `sky://statusbar/dispose-message`. The four entry channels (`update`, `set-entry`, `dispose`, `dispose-entry`) are registered with an explicit no-op handler so `InstallSkyBridge.Register` still emits their `cel:statusbar:*` DOM mirrors and the one-listener-per-channel rule stays visible.
 * - `SetMessage(<Payload>)`: renders Mountain's `{ id, text }` and Vine's `{ text, hideAfter }` messages through `status.extensionMessage.<id>` (left-aligned, `Number.MIN_VALUE` priority); a numeric `hideAfter` arms a dispose timer, an empty text or `visible: false` disposes it. `DisposeMessage(<Payload>)` clears the timer and accessor for `id` (default `status.extensionMessage`).
 * - `SetOrUpdateEntry(<Payload>)`: no-op. Under native extension-host RPC the stock renderer `MainThreadStatusBar` receives the ext-host `$setEntry`/`$disposeEntry` frames directly and owns entry state, so Sky keeps no accessor map, no readiness gate and no entry builder. `InstallDeadChannelListeners` still routes `sky://statusbar/create` here only to keep its diagnostic `cel:statusbar:create` relay.
 *
 * ## Limits
 *
 * - A missing `Statusbar` service or empty id is a silent no-op for messages; `addEntry`/`update` throws are reported with `RecordDiagnostic`.
 * - Entry payloads are intentionally dropped by the workbench path; they remain observable only as `cel:statusbar:*` DOM events.
 * - `$(icon)` markers in message text are passed through unchanged; the workbench paints them through `renderLabelWithIcons`.
 */
import {
import { CelServiceKey, ReadCelServiceValue } from "../../../../../../Services.Registry.js";
	ScheduleTimeout,
	SystemClock,
	type Timer,
} from "@codeeditorland/common/Target/Function/Clock.js";

import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

/** One statusbar entry in workbench shape. */
type StatusbarEntry = {
	/** Accessible name. */
	name: string;

	/** Display text; `$(icon)` markers are kept for the workbench's icon label. */
	text: string;

	/** Tooltip, passed through. */
	tooltip: unknown;

	/** Command run on click. */
	command: unknown;

	/** Accessible label. */
	ariaLabel: string;

	/** Accessible role. */
	role: unknown;

	/** Background color. */
	backgroundColor: unknown;

	/** Foreground color. */
	color: unknown;
};

/** The accessor returned by `IStatusbarService.addEntry`. */
interface StatusbarAccessor {
	/** Replace the entry. */
	update(Entry: StatusbarEntry): void;

	/** Remove the entry. */
	dispose(): void;
}

/** The subset of `IStatusbarService` this installer writes to. */
interface StatusbarService {
	/** Add an entry under `<ID>` and return its accessor. */
	addEntry(
		Entry: StatusbarEntry,

		ID: string,

		Alignment: number,

		Priority?: number,
	): StatusbarAccessor;
}

/** Service handles this installer reads from `__CEL_SERVICES__`. */
interface ServicesProbe {
	/** Statusbar service. */
	Statusbar?: StatusbarService;
}

/** Register the message listeners and return the entry no-op. */
export default async (Dependencies: {
	Register: (
		Channel: string,

		Handler: (Payload: any) => void,
	) => Promise<void>;

	GetServices: () => ServicesProbe | null;
}): Promise<{ SetOrUpdateEntry: (Payload: any) => void }> => {
	const { Register, GetServices } = Dependencies;

	/** Transient message accessors and their optional auto-hide timers. */
	const MessageAccessors = new Map<
		string,
		{
			Accessor: StatusbarAccessor;

			Timer?: Timer;
		}
	>();

	/** Resolve the message id from the Mountain or Vine payload shape. */
	const MessageID = (Payload: any): string =>
		String(Payload?.id ?? Payload?.messageID ?? "status.extensionMessage");

	/** Dispose a transient status-bar message and cancel its hide timer. */
	const DisposeMessage = (Payload: any): void => {
		const ID = MessageID(Payload);

		const Entry = MessageAccessors.get(ID);

		if (!Entry) return;

		Entry.Timer?.Cancel();

		try {
			Entry.Accessor.dispose();
		} catch {
			/* swallow */
		}

		MessageAccessors.delete(ID);
	};

	/** Show or update a transient status-bar message. */
	const SetMessage = (Payload: any): void => {
		const Services = GetServices();

		if (!ReadCelServiceValue<any>(CelServiceKey.Statusbar, Services)) return;

		const ID = MessageID(Payload);

		const Text = String(Payload?.text ?? Payload?.message ?? "");

		if (Payload?.visible === false || Text.length === 0) {
			DisposeMessage(Payload);

			return;
		}

		const Entry: StatusbarEntry = {
			ariaLabel: Text,

			backgroundColor: undefined,

			color: undefined,

			command: undefined,

			name: "Extension Status",

			role: undefined,

			text: Text,

			tooltip: undefined,
		};

		const Existing = MessageAccessors.get(ID);

		if (Existing) {
			try {
				Existing.Accessor.update(Entry);
			} catch (Error) {
				RecordDiagnostic(
					DiagnosticEvent.BridgeServiceCallFailed,

					"[SkyBridge] statusbar message update failed",

					{
						Detail: [ID, Error]
							.map((Each) =>
								Each instanceof Error
									? Each.message
									: String(Each),
							)
							.join(" | "),
						Source: "InstallStatusbar.ts:161",
						Tag: "sky-bridge",
					},
				);
			}

			Existing.Timer?.Cancel();

			Existing.Timer = undefined;
		} else {
			try {
				const Accessor = Services.Statusbar.addEntry(
					Entry,

					`status.extensionMessage.${ID}`,

					0,

					Number.MIN_VALUE,
				);

				MessageAccessors.set(ID, { Accessor });
			} catch (Error) {
				RecordDiagnostic(
					DiagnosticEvent.BridgeServiceCallFailed,

					"[SkyBridge] statusbar message addEntry failed",

					{
						Detail: [ID, Error]
							.map((Each) =>
								Each instanceof Error
									? Each.message
									: String(Each),
							)
							.join(" | "),
						Source: "InstallStatusbar.ts:189",
						Tag: "sky-bridge",
					},
				);

				return;
			}
		}

		const HideAfter = Number(
			Payload?.hideAfter ?? Payload?.hideAfterMs ?? NaN,
		);

		if (Number.isFinite(HideAfter) && HideAfter > 0) {
			const Tracked = MessageAccessors.get(ID);

			if (Tracked) {
				Tracked.Timer = ScheduleTimeout(
					SystemClock,

					() => DisposeMessage(Payload),

					HideAfter,
				);
			}
		}
	};

	/**
	 * Extension status-bar entries are owned by upstream VS Code's
	 * `MainThreadStatusBar` in the renderer. Cocoon's ext-host reply relay
	 * delivers `MainThreadStatusBarShape/$setEntry` and `$disposeEntry`
	 * directly to the stock renderer, which builds the entry's icon, text and
	 * accessible label and manages its lifecycle. The former Sky accessor
	 * map, readiness gate and entry builders were a second owner under the
	 * same ids and are removed; only these no-op registrations remain so
	 * `Register` keeps relaying the diagnostic `cel:statusbar:*` DOM events.
	 */
	const IgnoreOwnedEntry = (_Payload: any): void => {};

	await Register(SkyEvent.StatusBarUpdate, IgnoreOwnedEntry);

	await Register(SkyEvent.StatusBarSetEntry, IgnoreOwnedEntry);

	await Register(SkyEvent.StatusBarDispose, IgnoreOwnedEntry);

	await Register(SkyEvent.StatusBarDisposeEntry, IgnoreOwnedEntry);

	// `set-message` comes from Mountain's `StatusBarProvider`
	// `MessageManagement::Set` (`{ id, text }`) and Vine's
	// `StatusBarMessage` (`{ text, hideAfter }`); `dispose-message` is
	// Mountain's `MessageManagement::Dispose` (`{ id }`). They share the
	// transient message table, separate from extension status bar entries.
	await Register(SkyEvent.StatusBarSetMessage, SetMessage);

	await Register(SkyEvent.StatusBarDisposeMessage, DisposeMessage);

	return { SetOrUpdateEntry: IgnoreOwnedEntry };
};
