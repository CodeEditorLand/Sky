/**
 * # Sky/Test/IconThemesBridge.test.ts: shipped icon themes register without extensions.
 *
 * @module Test/IconThemesBridge
 *
 * ## Contract
 *
 * - `InstallIconThemes` finds the shipped extensions root on disk from the
 *   renderer environment (an existence probe over the theme directories the
 *   generated table names), then appends every compile-time row of the
 *   generated `Asset/Themes.ts` table (`Maintain.AssetTables`), grouped by the
 *   table's own `Directory` values through the registry's `onThemes` even when
 *   the extension registry contributed nothing.
 * - `%key%` labels are already resolved from `package.nls.json` in the
 *   generated table; theme ids use the manifest publisher/name
 *   (`vscode.vscode-theme-seti-vs-seti`). No `package.json` or
 *   `package.nls.json` is read or parsed at runtime.
 * - The registry change event fires with the added themes and
 *   `restoreFileIconTheme` / `restoreProductIconTheme` run once.
 * - An extension already present in the registry is skipped, and a missing
 *   root returns `[]` without claiming the bootstrap flag.
 * - `MUST` fail on any missing registration, unresolved label or duplicate.
 *
 * ## Limits
 *
 * - Uses fake URI/file/registry objects and the real generated theme table;
 *   the real workbench theme service and disk are not executed.
 */

import { afterEach, describe, expect, it, vi } from "vitest";

import InstallIconThemes from "../Source/Function/Sky/Bridge/InstallIconThemes.js";
import { CreateFakeURI } from "./FakeBridge.js";

const Root = "C:/App/Static/extensions";

/** Build a recording theme registry whose `onThemes` mirrors the real one. */
const CreateRegistry = () => {
	return {
		extensionThemes: [] as any[],

		onDidChangeEmitter: { fire: vi.fn() },

		onThemes: vi.fn(
			(
				ExtensionData: any,

				Location: any,

				Contributions: any[],

				Resulting: any[] = [],
			) => {
				for (const Contribution of Contributions) {
					Resulting.push({
						extensionData: ExtensionData,

						id: `${ExtensionData.extensionId}-${Contribution.id}`,

						label: Contribution.label,

						location: {
							path: `${Location.path}/${Contribution.path}`,
						},

						settingsId: Contribution.id,
					});
				}

				return Resulting;
			},
		),
	} satisfies any;
};

/** Build a fake file service over `Files`, keyed by a path suffix. */
const CreateFileService = (Files: Record<string, string>) => ({
	exists: vi.fn(async (Uri: any) =>
		Object.keys(Files).some((Key) => Uri.path.endsWith(Key)),
	),

	readFile: vi.fn(async (Uri: any) => {
		const Key = Object.keys(Files).find((Each) => Uri.path.endsWith(Each));

		if (Key === undefined) throw new Error("ENOENT");

		const Bytes = new TextEncoder().encode(Files[Key]);

		return { value: { buffer: Bytes, byteLength: Bytes.byteLength } };
	}),
});

/**
 * The only file the fallback still probes: one generated theme directory's
 * `package.json` existence sentinel that anchors the shipped extensions root.
 * Manifests and label tables come from the generated `Asset/Themes.ts` table,
 * so the fake file service carries no readable manifest content.
 */
const Sentinel: Record<string, string> = {
	"theme-seti/package.json": "{}",
};

/** Prefix the sentinel with the on-disk extensions root. */
const FilesAt = (Prefix: string): Record<string, string> =>
	Object.fromEntries(
		Object.entries(Sentinel).map(([Key, Value]) => [
			`${Prefix}/${Key}`,

			Value,
		]),
	);

/** Build the fake services bag for one run. */
const CreateServices = (
	Files: Record<string, string>,

	Options: { ExistingFileExtensionId?: string } = {},
) => {
	const FileRegistry = CreateRegistry();

	const ProductRegistry = CreateRegistry();

	const ColorRegistry = CreateRegistry();

	if (Options.ExistingFileExtensionId) {
		FileRegistry.extensionThemes.push({
			extensionData: { extensionId: Options.ExistingFileExtensionId },

			id: `${Options.ExistingFileExtensionId}-existing`,
		});
	}

	const Theme = {
		colorThemeRegistry: ColorRegistry,

		environmentService: { _args: { cwd: "C:/App" } },

		fileIconThemeRegistry: FileRegistry,

		productIconThemeRegistry: ProductRegistry,

		restoreColorTheme: vi.fn(async () => true),

		restoreFileIconTheme: vi.fn(async () => true),

		restoreProductIconTheme: vi.fn(async () => true),
	};

	const File = CreateFileService(Files);

	return {
		ColorRegistry,

		File,

		FileRegistry,

		ProductRegistry,

		Services: { File, URI: CreateFakeURI(), WorkbenchTheme: Theme },

		Theme,
	};
};

afterEach(() => {
	delete (globalThis as any).__LAND_SHIPPED_ICON_THEMES__;
});

describe("shipped icon theme fallback", () => {
	it("registers the generated built-in color and file icon themes without extensions", async () => {
		const {
			Services,
			File,
			ColorRegistry,
			FileRegistry,
			ProductRegistry,
			Theme,
		} = CreateServices(FilesAt(Root));

		expect(
			await InstallIconThemes({
				GetServices: () => Services,
			}),
		).toEqual([
			"vscode.theme-abyss-Abyss",

			"vscode.theme-defaults-Light 2026",

			"vscode.theme-defaults-Dark 2026",

			"vscode.theme-defaults-Dark+",

			"vscode.theme-defaults-Dark Modern",

			"vscode.theme-defaults-Light+",

			"vscode.theme-defaults-Light Modern",

			"vscode.theme-defaults-Visual Studio Dark",

			"vscode.theme-defaults-Visual Studio Light",

			"vscode.theme-defaults-Default High Contrast",

			"vscode.theme-defaults-Default High Contrast Light",

			"vscode.theme-defaults-vs-minimal",

			"vscode.theme-kimbie-dark-Kimbie Dark",

			"vscode.vscode-modern-icons-vscode-modern-icons",

			"vscode.vscode-modern-icons-vscode-modern-color-icons",

			"vscode.theme-monokai-Monokai",

			"vscode.theme-monokai-dimmed-Monokai Dimmed",

			"vscode.theme-quietlight-Quiet Light",

			"vscode.theme-red-Red",

			"vscode.vscode-theme-seti-vs-seti",

			"vscode.theme-solarized-dark-Solarized Dark",

			"vscode.theme-solarized-light-Solarized Light",

			"vscode.theme-tomorrow-night-blue-Tomorrow Night Blue",

			"vscode.vscode-colorize-tests-Test Product Icons",
		]);

		expect(
			FileRegistry.extensionThemes.map((Theme: any) => [
				Theme.settingsId,

				Theme.label,
			]),
		).toEqual([
			["vs-minimal", "Minimal (Visual Studio Code)"],

			["vscode-modern-icons", "VS Code Modern Icons"],

			["vscode-modern-color-icons", "VS Code Modern Color Icons"],

			["vs-seti", "Seti (Visual Studio Code)"],
		]);

		expect(FileRegistry.extensionThemes[0].location.path).toBe(
			`/${Root}/theme-defaults/./fileicons/vs_minimal-icon-theme.json`,
		);

		expect(FileRegistry.extensionThemes[0].extensionData.extensionId).toBe(
			"vscode.theme-defaults",
		);

		// The generated table's own directory set decides which built-ins ship;
		// vscode-colorize-tests carries the table's one product icon theme.
		expect(ProductRegistry.extensionThemes).toHaveLength(1);

		expect(ProductRegistry.onDidChangeEmitter.fire).toHaveBeenCalledTimes(
			1,
		);

		expect(ProductRegistry.extensionThemes[0]).toMatchObject({
			id: "vscode.vscode-colorize-tests-Test Product Icons",

			label: "The Test Product Icon Theme",
		});

		expect(ColorRegistry.extensionThemes).toHaveLength(19);

		expect(ColorRegistry.extensionThemes[0]).toMatchObject({
			id: "vscode.theme-abyss-Abyss",

			label: "Abyss",
		});

		expect(ColorRegistry.extensionThemes[1]).toMatchObject({
			id: "vscode.theme-defaults-Light 2026",

			label: "Light 2026",
		});

		expect(ColorRegistry.extensionThemes[2]).toMatchObject({
			id: "vscode.theme-defaults-Dark 2026",

			label: "Dark 2026",
		});

		expect(ColorRegistry.extensionThemes[7]).toMatchObject({
			id: "vscode.theme-defaults-Visual Studio Dark",

			label: "Dark (Visual Studio)",
		});

		expect(ColorRegistry.extensionThemes[9]).toMatchObject({
			id: "vscode.theme-defaults-Default High Contrast",

			label: "Dark High Contrast",
		});

		expect(ColorRegistry.onDidChangeEmitter.fire).toHaveBeenCalledTimes(10);

		// One change event per shipped extension that contributed themes.
		expect(FileRegistry.onDidChangeEmitter.fire).toHaveBeenCalledTimes(3);

		expect(
			FileRegistry.onDidChangeEmitter.fire.mock.calls.reduce(
				(Total: number, Call: any[]) => Total + Call[0].added.length,

				0,
			),
		).toBe(4);

		expect(ProductRegistry.onDidChangeEmitter.fire).toHaveBeenCalledTimes(
			1,
		);

		expect(Theme.restoreFileIconTheme).toHaveBeenCalledTimes(1);

		expect(Theme.restoreProductIconTheme).toHaveBeenCalledTimes(1);

		expect(Theme.restoreColorTheme).toHaveBeenCalledTimes(1);

		// Only the root sentinel is probed; no manifest or label table is read.
		expect(File.exists).toHaveBeenCalled();

		expect(File.readFile).not.toHaveBeenCalled();

		// A second call is an idempotent no-op.
		await expect(
			InstallIconThemes({ GetServices: () => Services }),
		).resolves.toEqual([]);
	});

	it("skips an extension the real extension registry already registered", async () => {
		const { Services, FileRegistry } = CreateServices(FilesAt(Root), {
			ExistingFileExtensionId: "vscode.vscode-theme-seti",
		});

		expect(
			await InstallIconThemes({
				GetServices: () => Services,
			}),
		).not.toContain("vscode.vscode-theme-seti-vs-seti");

		expect(
			FileRegistry.extensionThemes.filter(
				(Theme: any) =>
					Theme.extensionData?.extensionId ===
					"vscode.vscode-theme-seti",
			),
		).toHaveLength(1);

		expect(
			FileRegistry.extensionThemes.some(
				(Theme: any) => Theme.settingsId === "vs-minimal",
			),
		).toBe(true);
	});

	it("returns [] and leaves the flag unset when no shipped root exists", async () => {
		const { Services, Theme } = CreateServices({});

		await expect(
			InstallIconThemes({ GetServices: () => Services }),
		).resolves.toEqual([]);

		expect(Theme.restoreFileIconTheme).not.toHaveBeenCalled();

		expect(
			(globalThis as any).__LAND_SHIPPED_ICON_THEMES__,
		).toBeUndefined();
	});

	it("waits for services that appear after the bridge was installed", async () => {
		const { Services, FileRegistry, Theme } = CreateServices(FilesAt(Root));

		let Calls = 0;

		const GetServices = () => {
			Calls++;

			// The bundled Electron layout installs the bridge before
			// ExposeAccessor populates __CEL_SERVICES__.
			return Calls < 3 ? null : Services;
		};

		const Registered = await InstallIconThemes({
			GetServices,

			TimeoutMs: 2000,
		});

		expect(Calls).toBeGreaterThanOrEqual(3);

		expect(Registered).toContain("vscode.vscode-theme-seti-vs-seti");

		expect(FileRegistry.extensionThemes).toHaveLength(4);

		expect(Theme.restoreFileIconTheme).toHaveBeenCalledTimes(1);
	});

	it("returns [] after the wait budget when services never appear", async () => {
		await expect(
			InstallIconThemes({ GetServices: () => null, TimeoutMs: 80 }),
		).resolves.toEqual([]);

		expect(
			(globalThis as any).__LAND_SHIPPED_ICON_THEMES__,
		).toBeUndefined();
	});
});
