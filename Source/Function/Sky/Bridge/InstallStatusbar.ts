/**
 * # Element/Sky/Source/Function/Sky/Bridge/InstallStatusbar.ts: routes the four `sky://statusbar/*` channels into the workbench's `IStatusbarService`.
 *
 * ## Contract
 *
 * - `InstallStatusbar({ Register, GetServices }) -> Promise<{ SetOrUpdateEntry }>`: registers `sky://statusbar/update` and `sky://statusbar/set-entry` on `SetOrUpdateEntry`, and `sky://statusbar/dispose` and `sky://statusbar/dispose-entry` on `DisposeEntry`; returns `SetOrUpdateEntry` for other installers.
 * - `SetOrUpdateEntry(<Payload>)`: resolves the id from `id`, `handle` or `entryId`; updates the existing accessor, or calls `Statusbar.addEntry(entry, id, alignment, priority)` and stores the accessor; `visible: false` disposes the entry instead.
 * - `DisposeEntry(<Payload>)`: disposes and forgets the accessor for the id.
 * - `alignment`: numeric `0`/`1` is kept, `"right"`/`"RIGHT"` maps to `1`, anything else to `0` (LEFT).
 * - MUST normalize colors to `{ id }` (or a string) so the workbench's `isThemeColor` check accepts them.
 *
 * ## Limits
 *
 * - A missing `Statusbar` service or empty id is a silent no-op; `addEntry`/`update` throws are reported with `ToMountain`.
 * - `$(icon)` codicon markers are stripped from `text`; `ariaLabel` falls back to the raw text, then `""`.
 */
import { ToMountain } from "./Diagnostic.js";

/** One statusbar entry in workbench shape. */
type StatusbarEntry = {

	/** Accessible name. */
	name: string;

	/** Display text, with codicon markers stripped. */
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

	/** Add an entry under `<Id>` and return its accessor. */
	addEntry(
		Entry: StatusbarEntry,

		Id: string,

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

	// Colors arrive as a plain string, a `ThemeColor`-shaped `{ id }`, or a
	// serialized instance carrying `_id`. The workbench's `isThemeColor`
	// check requires a string `id` property, so re-shape before handing
	// the entry to `IStatusbarService`.
	/** Normalize a string, `{ id }` or `{ _id }` color to the workbench's shape. */
	const NormalizeColor = (Raw: any): unknown => {
		if (typeof Raw === "string") return Raw;

		const Id = Raw?.id ?? Raw?._id;

		return typeof Id === "string" ? { id: Id } : undefined;
	};

	/** Build the workbench entry from a `sky://statusbar/*` payload. */
	const BuildEntry = (Payload: any): StatusbarEntry => ({
		ariaLabel:
			Payload?.accessibilityInformation?.label ?? Payload?.text ?? "",
		backgroundColor: NormalizeColor(Payload?.backgroundColor),

		color: NormalizeColor(Payload?.color),

		command: Payload?.command,

		name: Payload?.name ?? Payload?.extension ?? "extension",

		role: Payload?.accessibilityInformation?.role,

		text: String(Payload?.text ?? "").replace(
			/\$\([^)]*(?:~spin)?\)\s*/g,
			"",
		),

		tooltip: Payload?.tooltip,
	});

	/** Map a numeric or string alignment to `0` (LEFT) or `1` (RIGHT). */
	const AlignmentToNumber = (Raw: any): number => {
		if (Raw === 0 || Raw === 1) return Raw;

		if (Raw === "right" || Raw === "RIGHT") return 1;

		return 0;
	};

	/** Add or update the entry named by the payload; `visible: false` disposes it. */
	const SetOrUpdateEntry = (Payload: any): void => {
		const Services = GetServices();

		if (!Services?.Statusbar) return;

		const Id = String(
			Payload?.id ?? Payload?.handle ?? Payload?.entryId ?? "",
		);

		if (!Id) return;

		// `item.hide()` arrives as `visible: false` - stock VS Code maps
		// hide to `$disposeEntry`, so drop the accessor; the next
		// `show()` pushes a full snapshot and re-adds the entry.
		if (Payload?.visible === false) {
			DisposeEntry(Payload);

			return;
		}

		const Existing = StatusbarAccessors.get(Id);

		if (Existing) {
			try {
				Existing.update(BuildEntry(Payload));
			} catch (Error) {
				ToMountain(
					"sky-bridge",

					"[SkyBridge] statusbar update failed",

					Id,

					Error,
				);
			}

			return;
		}

		try {
			const Accessor = Services.Statusbar.addEntry(
				BuildEntry(Payload),

				Id,

				AlignmentToNumber(Payload?.alignment),

				typeof Payload?.priority === "number"
					? Payload.priority
					: undefined,
			);

			StatusbarAccessors.set(Id, Accessor);
		} catch (Error) {
			ToMountain(
				"sky-bridge",

				"[SkyBridge] statusbar addEntry failed",

				Id,

				Error,
			);
		}
	};

	/** Dispose and forget the entry named by the payload. */
	const DisposeEntry = (Payload: any): void => {
		const Id = String(
			Payload?.id ?? Payload?.handle ?? Payload?.entryId ?? "",
		);

		if (!Id) return;

		const Accessor = StatusbarAccessors.get(Id);

		if (Accessor) {
			try {
				Accessor.dispose();
			} catch {
				/* swallow */
			}

			StatusbarAccessors.delete(Id);
		}
	};

	await Register("sky://statusbar/update", SetOrUpdateEntry);

	await Register("sky://statusbar/set-entry", SetOrUpdateEntry);

	await Register("sky://statusbar/dispose", DisposeEntry);

	await Register("sky://statusbar/dispose-entry", DisposeEntry);

	return { SetOrUpdateEntry };
};
