/**
 * # Sky/Source/Function/Sky/Bridge/InstallIconThemes.ts: registers the shipped theme contributions (color, file icon, product icon) when the extension registry is empty.
 *
 * ## Contract
 *
 * - Default export `InstallIconThemes({ GetServices, TimeoutMs? }) -> Promise<string[]>`:
 *   waits through the shared `ServiceReadiness` `WaitForServices` for the workbench
 *   theme service and file service to appear on `__CEL_SERVICES__`
 *   (`cel:services-ready` / `cel:workbench-ready` plus a 50 ms poll, bounded
 *   by `TimeoutMs` = 30000 ms) because bundled layouts can
 *   install the bridge before `ExposeAccessor` runs, locates the shipped
 *   extensions root on disk, then appends every compile-time theme row from the
 *   generated `Generated/Asset/Themes.ts` table (`Maintain.AssetTables`,
 *   projected from the Rest contribution fact and the pinned extensions'
 *   `package.nls.json`), grouped by the table's own `Directory` values (no hand
 *   directory list),
 *   to the live `WorkbenchTheme.colorThemeRegistry` /
 *   `fileIconThemeRegistry` / `productIconThemeRegistry` through the registry's
 *   own `onThemes(...)`, then fires the registry's change event and calls
 *   `restoreColorTheme()` / `restoreFileIconTheme()` /
 *   `restoreProductIconTheme()` so the configured theme is applied.
 * - MUST skip a contribution whose `extensionData.extensionId` is already
 *   registered, so a real built-in-extension scan and this fallback never
 *   duplicate a theme; a later real scan replaces `extensionThemes` wholesale
 *   through the extension point handler.
 * - MUST NOT rely on the extension registry, extension point users or the
 *   scanner: file/product icon themes are static assets that must render even
 *   when `extensions` is empty.
 * - MUST NOT read or JSON-parse `package.json` / `package.nls.json` at
 *   runtime: labels arrive already localized in the generated table (a
 *   `%key%` label resolved through `package.nls.json`, falling back to the
 *   theme id, else the raw label).
 * - The shipped root is probed from the renderer's environment (`_args.cwd`,
 *   `_args.execPath`, `builtinExtensionsPath`, `appRoot` plus the
 *   `Static/extensions`, `Static/Application/extensions`,
 *   `resources/app/extensions` and `extensions` layouts) with
 *   `IFileService.exists`; the first root that holds any generated theme
 *   directory's `package.json` wins. The probe only anchors the theme file
 *   locations (`URI.file(<root>/<directory>)`); no file is read.
 * - Non-fatal: every failure is swallowed and the result is the list of theme
 *   ids actually added (empty on no-op/failure). Idempotent through the
 *   `__LAND_SHIPPED_ICON_THEMES__` global once a root has been found.
 *
 * ## Limits
 *
 * - The generated table carries every built-in extension with theme
 *   contributions; the fallback registers every directory the table names, so
 *   adding or removing a shipped theme extension needs no source change here.
 *   Marketplace and user-extension themes still arrive through the extension
 *   registry.
 * - Registers color, file icon and product icon themes from those rows;
 *   language contributions and other extension points are untouched.
 * - When no candidate root exists on disk (for example a Node server whose
 *   extensions are not beside its executable) the function returns `[]` and
 *   the normal extension-contributed path is left untouched.
 */

import { THEME_ROWS } from "../../../Generated/Asset/Themes.js";
import { WaitForServices } from "./ServiceReadiness.js";
import { CelServiceKey, ReadCelService } from "./Services.Registry.js";

/** One `contributes.iconThemes` / `contributes.productIconThemes` row. */
type ThemeContribution = {
	/** Theme id as used in settings. */
	id?: string;

	/** Display label, already localized by the generated table. */
	label?: string;

	/** Path relative to the extension folder. */
	path?: string;

	/** Color theme base type (`vs`, `vs-dark`, `hc-black`, `hc-light`). */
	uiTheme?: string;
};

/** Every built-in extension directory the generated theme table names, sorted. */
const ThemeDirectories: readonly string[] = Array.from(
	new Set(THEME_ROWS.map((Row) => Row.Directory)),
).sort();

/** Global flag proving the fallback already ran against a real root. */
const BootstrapFlag = "__LAND_SHIPPED_ICON_THEMES__";

/** Normalize a filesystem path to forward slashes without a trailing slash. */
const NormalizePath = (Value: unknown): string =>
	String(Value ?? "")
		.replace(/\\/g, "/")
		.replace(/\/+$/, "");

/** The parent directory of a normalized path. */
const Dirname = (Path: string): string => Path.replace(/\/[^/]*$/, "");

/** The candidate on-disk built-in extensions roots for one environment. */
const CandidateRoots = (Environment: any): string[] => {
	const Args = Environment?._args ?? {};

	const Roots: string[] = [];

	const Add = (Value: unknown): void => {
		const Path = NormalizePath(Value);

		if (Path && !Roots.includes(Path)) Roots.push(Path);
	};

	Add(Environment?.builtinExtensionsPath);

	Add(Args.builtinExtensionsPath);

	const Bases: unknown[] = [
		Args.cwd,

		Args.execPath ? Dirname(NormalizePath(Args.execPath)) : "",

		Environment?.appRoot,

		Args.appRoot,

		Args.appRoot ? Dirname(NormalizePath(Args.appRoot)) : "",
	];

	for (const Base of Bases) {
		const Root = NormalizePath(Base);

		if (!Root) continue;

		Add(`${Root}/Static/extensions`);

		Add(`${Root}/Static/Application/extensions`);

		Add(`${Root}/resources/app/extensions`);

		Add(`${Root}/extensions`);
	}

	return Roots;
};

/** Whether `Path` exists according to the workbench file service. */
const Exists = async (
	File: any,

	URI: any,

	Path: string,
): Promise<boolean> => {
	try {
		return !!(await File.exists(URI.file(Path)));
	} catch {
		return false;
	}
};

/** The generated rows of one shipped theme extension. */
type ThemeRow = (typeof THEME_ROWS)[number];

/** The `ExtensionData` shape the theme registry records for one extension. */
const ExtensionDataFor = (Row: ThemeRow): Record<string, unknown> => ({
	extensionId: Row.ExtensionID,

	extensionIsBuiltin: true,

	extensionName: Row.Name,

	extensionPublisher: Row.Publisher,
});

/** Map generated rows to the contribution shape the registry consumes. */
const ContributionsOf = (Rows: readonly ThemeRow[]): ThemeContribution[] =>
	Rows.map((Row) =>
		Row.Kind === "theme"
			? {
					id: Row.ID,

					label: Row.Label,

					path: Row.Path,

					uiTheme: Row.UITheme,
				}
			: {
					id: Row.ID,

					label: Row.Label,

					path: Row.Path,
				},
	);

/** Whether the registry already holds a contribution from `ExtensionID`. */
const HasExtension = (Registry: any, ExtensionID: string): boolean =>
	Array.isArray(Registry?.extensionThemes) &&
	Registry.extensionThemes.some(
		(Theme: any) => Theme?.extensionData?.extensionId === ExtensionID,
	);

/**
 * Append `Contributions` to `Registry` through its own `onThemes` and fire the
 * registry change event for the added themes. Returns the added theme ids.
 */
const AddThemes = (
	Registry: any,

	ExtensionData: Record<string, unknown>,

	Location: unknown,

	Contributions: ThemeContribution[],
): string[] => {
	if (!Registry || typeof Registry.onThemes !== "function") return [];

	const Existing: any[] = Array.isArray(Registry.extensionThemes)
		? Registry.extensionThemes
		: [];

	const Before = Existing.length;

	try {
		Registry.onThemes(ExtensionData, Location, Contributions, Existing);
	} catch {
		return [];
	}

	const Added = Existing.slice(Before);

	if (Added.length === 0) return [];

	try {
		Registry.onDidChangeEmitter?.fire?.({
			added: Added,

			removed: [],

			themes: Existing,
		});
	} catch {
		/* the registry still holds the themes even if a listener throws */
	}

	return Added.map((Theme: any) => String(Theme?.id ?? ""));
};

/** The workbench services this installer needs once they are exposed. */
type ReadyServices = {
	/** The live `__CEL_SERVICES__` bag. */
	Services: any;

	/** `IWorkbenchThemeService`. */
	Theme: any;

	/** Workbench `URI` class. */
	URI: any;

	/** Workbench `IFileService`. */
	File: any;
};

/**
 * Register the shipped icon themes when the extension registry contributed
 * none. Returns the ids of the themes actually added.
 */
export default async (Dependencies: {
	GetServices: () => any;

	/** Override the service-wait budget (default 30000 ms). */
	TimeoutMs?: number;
}): Promise<string[]> => {
	const Registered: string[] = [];

	try {
		const Global = globalThis as any;

		if (Global[BootstrapFlag]) return Registered;

		const Ready = await WaitForServices<any, ReadyServices>({
			GetServices: () => Dependencies?.GetServices?.(),

			Resolve: (Services) => {
				const Theme =
					ReadCelService<any>(
						CelServiceKey.WorkbenchTheme,

						Services,
					) ?? ReadCelService<any>(CelServiceKey.Theme, Services);

				const URI = ReadCelService<any>(CelServiceKey.URI, Services);

				const File = ReadCelService<any>(CelServiceKey.File, Services);

				return Theme && URI && File
					? { File, Services, Theme, URI }
					: undefined;
			},

			TimeoutMs: Dependencies?.TimeoutMs ?? 30000,
		});

		if (!Ready) return Registered;

		if (Global[BootstrapFlag]) return Registered;

		const { Theme, URI, File } = Ready;

		const FileRegistry = Theme.fileIconThemeRegistry;

		const ProductRegistry = Theme.productIconThemeRegistry;

		const ColorRegistry = Theme.colorThemeRegistry;

		const Environment = Theme.environmentService ?? {};

		let Root: string | undefined;

		for (const Candidate of CandidateRoots(Environment)) {
			const Found = await Promise.all(
				ThemeDirectories.map((Directory) =>
					Exists(File, URI, `${Candidate}/${Directory}/package.json`),
				),
			);

			if (Found.some(Boolean)) {
				Root = Candidate;

				break;
			}
		}

		if (!Root) return Registered;

		Global[BootstrapFlag] = true;

		for (const Directory of ThemeDirectories) {
			const Rows = THEME_ROWS.filter(
				(Row) => Row.Directory === Directory,
			);

			const First = Rows[0];

			if (First === undefined) continue;

			const ExtensionData = ExtensionDataFor(First);

			const ExtensionID = First.ExtensionID;

			const Location = URI.file(`${Root}/${Directory}`);

			const ColorThemes = ContributionsOf(
				Rows.filter((Row) => Row.Kind === "theme"),
			);

			const IconThemes = ContributionsOf(
				Rows.filter((Row) => Row.Kind === "iconTheme"),
			);

			const ProductThemes = ContributionsOf(
				Rows.filter((Row) => Row.Kind === "productIconTheme"),
			);

			if (
				ColorThemes.length > 0 &&
				!HasExtension(ColorRegistry, ExtensionID)
			) {
				Registered.push(
					...AddThemes(
						ColorRegistry,

						ExtensionData,

						Location,

						ColorThemes,
					),
				);
			}

			if (
				IconThemes.length > 0 &&
				!HasExtension(FileRegistry, ExtensionID)
			) {
				Registered.push(
					...AddThemes(
						FileRegistry,

						ExtensionData,

						Location,

						IconThemes,
					),
				);
			}

			if (
				ProductThemes.length > 0 &&
				!HasExtension(ProductRegistry, ExtensionID)
			) {
				Registered.push(
					...AddThemes(
						ProductRegistry,

						ExtensionData,

						Location,

						ProductThemes,
					),
				);
			}
		}

		if (Registered.length > 0) {
			try {
				await Theme.restoreColorTheme?.();
			} catch {
				/* applying the theme is best-effort; registration stands */
			}

			try {
				await Theme.restoreFileIconTheme?.();
			} catch {
				/* applying the theme is best-effort; registration stands */
			}

			try {
				await Theme.restoreProductIconTheme?.();
			} catch {
				/* applying the theme is best-effort; registration stands */
			}
		}
	} catch {
		/* non-fatal: icons stay on the extension-contributed path */
	}

	return Registered;
};
