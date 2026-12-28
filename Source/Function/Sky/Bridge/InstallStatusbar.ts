/**
 * # Element/Sky/Source/Function/Sky/Bridge/InstallStatusbar.ts: routes the five `sky://statusbar/*` channels into the workbench's `IStatusbarService`.
 *
 * ## Contract
 *
 * - `InstallStatusbar({ Register, GetServices }) -> Promise<{ SetOrUpdateEntry }>`: registers `sky://statusbar/update` and `sky://statusbar/set-entry` on `SetOrUpdateEntry`; `sky://statusbar/dispose` and `sky://statusbar/dispose-entry` on `DisposeEntry`; and `sky://statusbar/set-message` / `sky://statusbar/dispose-message` on `SetMessage` / `DisposeMessage`. Returns `SetOrUpdateEntry` for other installers (`InstallDeadChannelListeners` routes `sky://statusbar/create` through it). Dispose channels carry `{ id }`: Mountain's `SkyEmit::DisposeStatusBarItem` and `StatusBarLifecycle` (`statusBar.dispose`) emit `dispose`, Vine's `DisposeStatusBarItem` (`disposeStatusBarItem`) emits `dispose-entry`.
 * - `SetOrUpdateEntry(<Payload>)`: resolves the id from `id`, `handle` or `entryID`; updates the existing accessor, or calls `Statusbar.addEntry(entry, id, alignment, priority)` and stores the accessor; `visible: false` disposes the entry instead.
 * - `DisposeEntry(<Payload>)`: disposes and forgets the accessor for the id.
 * - `SetMessage(<Payload>)`: renders Mountain's `{ id, text }` and Vine's `{ text, hideAfter }` status-bar messages through a separate `status.extensionMessage.<id>` accessor (left-aligned, `Number.MIN_VALUE` priority); a numeric `hideAfter` arms a dispose timer, an empty text or `visible: false` disposes it. `DisposeMessage(<Payload>)` clears the timer and accessor for `id` (default `status.extensionMessage`).
 * - `alignment`: numeric `0`/`1` is kept, `"right"`/`"RIGHT"` maps to `1`, anything else to `0` (LEFT).
 * - MUST normalize colors to `{ id }` (or a string) so the workbench's `isThemeColor` check accepts them.
 *
 * ## Limits
 *
 * - A missing `Statusbar` service or empty id is a silent no-op; `addEntry`/`update` throws are reported with `ToMountain`.
 * - `$(icon)` codicon markers (including the `~spin` modifier) are preserved in `text` so the workbench's `renderLabelWithIcons` paints them; `ariaLabel` falls back to the text with markers stripped, then the raw text, then `""`.
 */
import ToMountain from "./Diagnostic.js";

import { CreateServiceGate } from "./ServiceReadiness.js";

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

/** Register the statusbar listeners and return `SetOrUpdateEntry`. */
export default async (Dependencies: {
	Register: (
		Channel: string,

		Handler: (Payload: any) => void,
	) => Promise<void>;

	GetServices: () => ServicesProbe | null;
}): Promise<{ SetOrUpdateEntry: (Payload: any) => void }> => {
	const { Register, GetServices } = Dependencies;

	/** Accessors by entry id, so updates reuse the handle returned by `addEntry`. */
	const StatusbarAccessors = new Map<string, StatusbarAccessor>();

	// `InstallSkyBridge` can run before `__CEL_SERVICES__` is published and
	// `sky:replay-events` emits the retained status-bar entries at that
	// moment. The shared gate keeps the latest payload per id until
	// `IStatusbarService` exists (woken by the ready events and a bounded
	// 50 ms retry) instead of dropping the replayed items.
	const StatusbarGate = CreateServiceGate<ServicesProbe>({
		GetServices,

		Requires: ["Statusbar"],
	});

	/** Transient message accessors and their optional auto-hide timers. */
	const MessageAccessors = new Map<
		string,
		{
			Accessor: StatusbarAccessor;

			Timer?: ReturnType<typeof setTimeout>;
		}
	>();

	// Colors arrive as a plain string, a `ThemeColor`-shaped `{ id }`, or a
	// serialized instance carrying `_id`. The workbench's `isThemeColor`
	// check requires a string `id` property, so re-shape before handing
	// the entry to `IStatusbarService`.
	/** Normalize a string, `{ id }` or `{ _id }` color to the workbench's shape. */
	const NormalizeColor = (Raw: any): unknown => {
		if (typeof Raw === "string") return Raw;

		const ID = Raw?.id ?? Raw?._id;

		return typeof ID === "string" ? { id: ID } : undefined;
	};

	/** Build the workbench entry from a `sky://statusbar/*` payload. */
	const BuildEntry = (Payload: any): StatusbarEntry => {
		// The workbench status bar renders `text` through `renderLabelWithIcons`,
		// so `$(icon)` (and `$(icon~spin)`) markers must survive the bridge.
		// Stripping them here left every extension status-bar item without its
		// icon. Only the accessible-label fallback uses the plain text.
		const RawText = String(Payload?.text ?? "");

		const PlainText = RawText.replace(/\$\([^)]*\)\s*/g, "").trim();

		return {
			ariaLabel:
				Payload?.accessibilityInformation?.label ??
				(PlainText.length > 0 ? PlainText : RawText),

			backgroundColor: NormalizeColor(Payload?.backgroundColor),

			color: NormalizeColor(Payload?.color),

			command: Payload?.command,

			name: Payload?.name ?? Payload?.extension ?? "extension",

			role: Payload?.accessibilityInformation?.role,

			text: RawText,

			tooltip: Payload?.tooltip,
		};
	};

	/** Map a numeric or string alignment to `0` (LEFT) or `1` (RIGHT). */
	const AlignmentToNumber = (Raw: any): number => {
		if (Raw === 0 || Raw === 1) return Raw;

		if (Raw === "right" || Raw === "RIGHT") return 1;

		return 0;
	};

	/** Apply one entry once `IStatusbarService` exists; `visible: false` disposes it. */
	const ApplyEntry = (Payload: any): boolean => {
		const Services = GetServices();

		const ID = String(
			Payload?.id ?? Payload?.handle ?? Payload?.entryID ?? "",
		);

		if (!ID) return true;

		if (!Services?.Statusbar) return false;

		// `item.hide()` arrives as `visible: false` - stock VS Code maps
		// hide to `$disposeEntry`, so drop the accessor; the next
		// `show()` pushes a full snapshot and re-adds the entry.
		if (Payload?.visible === false) {
			DisposeEntry(Payload);

			return true;
		}

		const Existing = StatusbarAccessors.get(ID);

		if (Existing) {
			try {
				Existing.update(BuildEntry(Payload));
			} catch (Error) {
				ToMountain(
					"sky-bridge",

					"[SkyBridge] statusbar update failed",

					ID,

					Error,
				);
			}

			return true;
		}

		try {
			const Accessor = Services.Statusbar.addEntry(
				BuildEntry(Payload),

				ID,

				AlignmentToNumber(Payload?.alignment),

				typeof Payload?.priority === "number"
					? Payload.priority
					: undefined,
			);

			StatusbarAccessors.set(ID, Accessor);
		} catch (Error) {
			ToMountain(
				"sky-bridge",

				"[SkyBridge] statusbar addEntry failed",

				ID,

				Error,
			);
		}

		return true;
	};

	/**
	 * Extension status-bar entries are owned by upstream VS Code's
	 * `MainThreadStatusBar` in the renderer. Cocoon's ext-host reply relay
	 * delivers `MainThreadStatusBarShape/$setEntry` and `$disposeEntry`
	 * directly to the stock renderer, which already builds the entry's
	 * icon, text and accessible label and manages its lifecycle. Adding the
	 * same entry here from Mountain's translated `sky://statusbar/*` events
	 * produced a second DOM item under the same id for every extension item
	 * (Prettier showed up twice, once with a normalized aria-label and once
	 * with the stock label). Keep this bridge's message channels, but leave
	 * extension entries to the stock workbench owner.
	 */
	const NativeStatusBarOwnsEntries = true;

	/** Add or update the entry named by the payload; `visible: false` disposes it. */
	const SetOrUpdateEntry = (Payload: any): void => {
		if (NativeStatusBarOwnsEntries) return;

		const ID = String(
			Payload?.id ?? Payload?.handle ?? Payload?.entryID ?? "",
		);

		if (!ID) return;

		StatusbarGate.WhenReady(() => ApplyEntry(Payload), ID);
	};

	/** Dispose and forget the entry named by the payload. */
	const DisposeEntry = (Payload: any): void => {
		const ID = String(
			Payload?.id ?? Payload?.handle ?? Payload?.entryID ?? "",
		);

		if (!ID) return;

		StatusbarGate.Cancel(ID);

		const Accessor = StatusbarAccessors.get(ID);

		if (Accessor) {
			try {
				Accessor.dispose();
			} catch {
				/* swallow */
			}

			StatusbarAccessors.delete(ID);
		}
	};

	/** Resolve the message id from the Mountain or Vine payload shape. */
	const MessageID = (Payload: any): string =>
		String(Payload?.id ?? Payload?.messageID ?? "status.extensionMessage");

	/** Dispose a transient status-bar message and cancel its hide timer. */
	const DisposeMessage = (Payload: any): void => {
		const ID = MessageID(Payload);

		const Entry = MessageAccessors.get(ID);

		if (!Entry) return;

		if (Entry.Timer !== undefined) clearTimeout(Entry.Timer);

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

		if (!Services?.Statusbar) return;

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
				ToMountain(
					"sky-bridge",

					"[SkyBridge] statusbar message update failed",

					ID,

					Error,
				);
			}

			if (Existing.Timer !== undefined) clearTimeout(Existing.Timer);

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
				ToMountain(
					"sky-bridge",

					"[SkyBridge] statusbar message addEntry failed",

					ID,

					Error,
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
				Tracked.Timer = setTimeout(
					() => DisposeMessage(Payload),

					HideAfter,
				);
			}
		}
	};

	await Register("sky://statusbar/update", SetOrUpdateEntry);

	await Register("sky://statusbar/set-entry", SetOrUpdateEntry);

	// `dispose` comes from Mountain (`SkyEmit::DisposeStatusBarItem` /
	// `StatusBarLifecycle`); `dispose-entry` comes from Vine's
	// `DisposeStatusBarItem`. Both carry `{ id }` and retire the same
	// accessor, so keep both registrations.
	await Register("sky://statusbar/dispose", DisposeEntry);

	await Register("sky://statusbar/dispose-entry", DisposeEntry);

	// `set-message` comes from Mountain's `StatusBarProvider`
	// `MessageManagement::Set` (`{ id, text }`) and Vine's
	// `StatusBarMessage` (`{ text, hideAfter }`); `dispose-message` is
	// Mountain's `MessageManagement::Dispose` (`{ id }`). They share the
	// transient message table, separate from extension status bar entries.
	await Register("sky://statusbar/set-message", SetMessage);

	await Register("sky://statusbar/dispose-message", DisposeMessage);

	return { SetOrUpdateEntry };
};
