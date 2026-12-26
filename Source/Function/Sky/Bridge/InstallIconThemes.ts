/**
 * # Sky/Source/Function/Sky/Bridge/InstallIconThemes.ts: registers the shipped theme contributions (color, file icon, product icon) when the extension registry is empty.
 *
 * ## Contract
 *
 * - Default export `InstallIconThemes({ GetServices, TimeoutMs? }) -> Promise<string[]>`:
 *   waits for the workbench theme service and file service to appear on
 *   `__CEL_SERVICES__` (`cel:services-ready` / `cel:workbench-ready` plus a
 *   50 ms poll, bounded by `TimeoutMs` = 30000 ms) because bundled layouts can
 *   install the bridge before `ExposeAccessor` runs, locates the shipped
 *   extensions root on disk, reads the
 *   `package.json` of each theme extension that ships themes (`theme-seti`,
 *   `theme-defaults`, `theme-modern-icons`) and appends its
 *   `contributes.themes` / `contributes.iconThemes` /
 *   `contributes.productIconThemes` to the live
 *   `WorkbenchTheme.colorThemeRegistry` / `fileIconThemeRegistry` /
 *   `productIconThemeRegistry` through the registry's own `onThemes(...)`,
 *   then fires the registry's change event and calls `restoreColorTheme()` /
 *   `restoreFileIconTheme()` / `restoreProductIconTheme()` so the configured
 *   theme is applied.
 * - MUST skip a contribution whose `extensionData.extensionId` is already
 *   registered, so a real built-in-extension scan and this fallback never
 *   duplicate a theme; a later real scan replaces `extensionThemes` wholesale
 *   through the extension point handler.
 * - MUST NOT rely on the extension registry, extension point users or the
 *   scanner: file/product icon themes are static assets that must render even
 *   when `extensions` is empty.
 * - Resolves `%key%` labels from the extension's `package.nls.json` so the
 *   theme picker shows `Seti (Visual Studio Code)` rather than `%themeLabel%`.
 * - The shipped root is probed from the renderer's environment (`_args.cwd`,
 *   `_args.execPath`, `builtinExtensionsPath`, `appRoot` plus the
 *   `Static/extensions`, `Static/Application/extensions`,
 *   `resources/app/extensions` and `extensions` layouts) with
 *   `IFileService.exists`; the first root that holds
 *   `theme-seti/package.json` wins.
 * - Non-fatal: every failure is swallowed and the result is the list of theme
 *   ids actually added (empty on no-op/failure). Idempotent through the
 *   `__LAND_SHIPPED_ICON_THEMES__` global once a root has been found.
 *
 * ## Limits
 *
 * - Only the three shipped theme extensions are considered; marketplace and
 *   user-extension themes still arrive through the extension registry.
 * - Registers color, file icon and product icon themes from those shipped
 *   manifests; language contributions and other extension points are untouched.
 * - When no candidate root exists on disk (for example a Node server whose
 *   extensions are not beside its executable) the function returns `[]` and
 *   the normal extension-contributed path is left untouched.
 */

/** One `contributes.iconThemes` / `contributes.productIconThemes` row. */
type ThemeContribution = {

	/** Theme id as used in settings. */
	id?: string;

	/** Display label, possibly an NLS placeholder. */
	label?: string;

	/** Path relative to the extension folder. */
	path?: string;

	/** Color theme base type (`vs`, `vs-dark`, `hc-black`, `hc-light`). */
	uiTheme?: string;
};

/** The subset of a built-in theme extension's `package.json` read here. */
type ThemeExtensionManifest = {

	/** Manifest name (not the directory name). */
	name?: string;

	/** Manifest publisher. */
	publisher?: string;

	/** Contributed themes. */
	contributes?: {
		/** Color themes. */
		themes?: ThemeContribution[];

		/** File icon themes. */
		iconThemes?: ThemeContribution[];

		/** Product icon themes. */
		productIconThemes?: ThemeContribution[];
	};
};

/** The built-in extensions that ship icon themes, by directory name. */
const ShippedThemeExtensions: readonly string[] = [
	"theme-seti",

	"theme-defaults",

	"theme-modern-icons",
];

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

/** Read one file as UTF-8 text, or `undefined` when it cannot be read. */
const ReadText = async (
	File: any,

	URI: any,

	Path: string,
): Promise<string | undefined> => {

	try {
		const Result = await File.readFile(URI.file(Path));

		const Value = Result?.value ?? Result;

		const Bytes = Value?.buffer ?? Value;

		if (typeof Value === "string") return Value;

		if (Bytes instanceof Uint8Array) return new TextDecoder().decode(Bytes);

		if (Bytes && typeof Bytes.byteLength === "number") {
			return new TextDecoder().decode(new Uint8Array(Bytes));
		}
	} catch {
		/* missing/unreadable file - caller skips this extension */
	}

	return undefined;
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

/** Resolve a `%key%` label through the extension's NLS table. */
const LocalizeLabel = (
	Theme: ThemeContribution,

	Nls: Record<string, unknown> | undefined,
): string => {

	const Raw = typeof Theme?.label === "string" ? Theme.label : "";

	const Match = /^%(.+)%$/.exec(Raw);

	if (!Match) return Raw || String(Theme?.id ?? "");

	const Key = Match[1];

	if (Key === undefined) return String(Theme?.id ?? Raw);

	const Value = Nls?.[Key];

	if (typeof Value === "string") return Value;

	return String(Theme?.id ?? Raw);
};

/** The `ExtensionData` shape the theme registry records for one extension. */
const ExtensionDataFor = (
	Manifest: ThemeExtensionManifest,

	Directory: string,
): Record<string, unknown> => {

	const Publisher =
		typeof Manifest?.publisher === "string" && Manifest.publisher.length > 0
			? Manifest.publisher
			: "vscode";

	const Name =
		typeof Manifest?.name === "string" && Manifest.name.length > 0
			? Manifest.name
			: Directory;

	return {
		extensionId: `${Publisher}.${Name}`,

		extensionIsBuiltin: true,

		extensionName: Name,

		extensionPublisher: Publisher,
	};
};

/** Whether the registry already holds a contribution from `ExtensionId`. */
const HasExtension = (Registry: any, ExtensionId: string): boolean =>
	Array.isArray(Registry?.extensionThemes) &&
	Registry.extensionThemes.some(
		(Theme: any) => Theme?.extensionData?.extensionId === ExtensionId,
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
 * Resolve the workbench services, waiting for `cel:services-ready` /
 * `cel:workbench-ready` (and polling as a fallback) when the bridge was
 * installed before `ExposeAccessor` populated `__CEL_SERVICES__`.
 *
 * `Bundled/Electron/Layout.astro` calls `InstallSkyBridge()` directly after
 * `Entry.js`, which can resolve before the workbench exposes its services; a
 * one-shot read of `GetServices()` there returned `null` and silently skipped
 * every icon theme. Returns `undefined` after `TimeoutMs` when the services
 * never appear.
 */
const WaitForReady = async (
	GetServices: (() => any) | undefined,

	TimeoutMs: number,
): Promise<ReadyServices | undefined> => {

	const Resolve = (): ReadyServices | undefined => {
		const Services = GetServices?.();

		const Theme = Services?.WorkbenchTheme ?? Services?.Theme;

		const URI = Services?.URI ?? (globalThis as any).__CEL_SERVICES__?.URI;

		const File =
			Services?.File ?? (globalThis as any).__CEL_SERVICES__?.File;

		return Theme && URI && File
			? { File, Services, Theme, URI }

			: undefined;
	};

	const Immediate = Resolve();

	if (Immediate) return Immediate;

	if (typeof setTimeout !== "function") return undefined;

	return await new Promise<ReadyServices | undefined>((Finish) => {
		let Done = false;

		const OnReady = (): void => {
			if (Done) return;

			const Ready = Resolve();

			if (!Ready) return;

			Done = true;

			clearTimeout(Timeout);

			clearInterval(Poll);

			try {
				(globalThis as any).removeEventListener?.(
					"cel:services-ready",

					OnReady,
				);

				(globalThis as any).removeEventListener?.(
					"cel:workbench-ready",

					OnReady,
				);
			} catch {
				/* listener cleanup is best-effort */
			}

			Finish(Ready);
		};

		const Timeout = setTimeout(() => {
			if (Done) return;

			Done = true;

			clearInterval(Poll);

			try {
				(globalThis as any).removeEventListener?.(
					"cel:services-ready",

					OnReady,
				);

				(globalThis as any).removeEventListener?.(
					"cel:workbench-ready",

					OnReady,
				);
			} catch {
				/* listener cleanup is best-effort */
			}

			Finish(undefined);
		}, TimeoutMs);

		const Poll = setInterval(OnReady, 50);

		try {
			(globalThis as any).addEventListener?.(
				"cel:services-ready",

				OnReady,
			);

			(globalThis as any).addEventListener?.(
				"cel:workbench-ready",

				OnReady,
			);
		} catch {
			/* polling still covers a host without DOM events */
		}
	});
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

		const Ready = await WaitForReady(
			Dependencies?.GetServices,

			Dependencies?.TimeoutMs ?? 30000,
		);

		if (!Ready) return Registered;

		if (Global[BootstrapFlag]) return Registered;

		const { Theme, URI, File } = Ready;

		const FileRegistry = Theme.fileIconThemeRegistry;

		const ProductRegistry = Theme.productIconThemeRegistry;

		const ColorRegistry = Theme.colorThemeRegistry;

		const Environment = Theme.environmentService ?? {};

		let Root: string | undefined;

		for (const Candidate of CandidateRoots(Environment)) {
			if (
				await Exists(File, URI, `${Candidate}/theme-seti/package.json`)
			) {
				Root = Candidate;

				break;
			}
		}

		if (!Root) return Registered;

		Global[BootstrapFlag] = true;

		for (const Directory of ShippedThemeExtensions) {
			const Base = `${Root}/${Directory}`;

			const ManifestText = await ReadText(
				File,

				URI,

				`${Base}/package.json`,
			);

			if (!ManifestText) continue;

			let Manifest: ThemeExtensionManifest;

			try {
				Manifest = JSON.parse(ManifestText);
			} catch {
				continue;
			}

			const Contributes = Manifest?.contributes ?? {};

			const ColorThemes: ThemeContribution[] = Array.isArray(
				Contributes.themes,
			)

				? Contributes.themes
				: [];

			const IconThemes: ThemeContribution[] = Array.isArray(
				Contributes.iconThemes,
			)

				? Contributes.iconThemes
				: [];

			const ProductThemes: ThemeContribution[] = Array.isArray(
				Contributes.productIconThemes,
			)

				? Contributes.productIconThemes
				: [];

			if (
				ColorThemes.length === 0 &&
				IconThemes.length === 0 &&
				ProductThemes.length === 0
			) {
				continue;
			}

			const ExtensionData = ExtensionDataFor(Manifest, Directory);

			const ExtensionId = String(ExtensionData["extensionId"]);

			const Location = URI.file(Base);

			let Nls: Record<string, unknown> | undefined;

			const NeedsNls = [
				...ColorThemes,
				...IconThemes,
				...ProductThemes,
			].some((Theme) => /^%.+%$/.test(String(Theme?.label ?? "")));

			if (NeedsNls) {
				try {
					Nls = JSON.parse(
						(await ReadText(
							File,

							URI,

							`${Base}/package.nls.json`,
						)) ?? "{}",
					);
				} catch {
					Nls = undefined;
				}
			}

			const Localized = (
				Themes: ThemeContribution[],
			): ThemeContribution[] =>
				Themes.map((Theme) => ({
					...Theme,

					label: LocalizeLabel(Theme, Nls),
				}));

			if (
				ColorThemes.length > 0 &&
				!HasExtension(ColorRegistry, ExtensionId)
			) {
				Registered.push(
					...AddThemes(
						ColorRegistry,

						ExtensionData,

						Location,

						Localized(ColorThemes),
					),
				);
			}

			if (
				IconThemes.length > 0 &&
				!HasExtension(FileRegistry, ExtensionId)
			) {
				Registered.push(
					...AddThemes(
						FileRegistry,

						ExtensionData,

						Location,

						Localized(IconThemes),
					),
				);
			}

			if (
				ProductThemes.length > 0 &&
				!HasExtension(ProductRegistry, ExtensionId)
			) {
				Registered.push(
					...AddThemes(
						ProductRegistry,

						ExtensionData,

						Location,

						Localized(ProductThemes),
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
