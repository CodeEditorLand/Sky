/**
 * # Sky/Test/IconThemesBridge.test.ts: shipped icon themes register without extensions.
 *
 * @module Test/IconThemesBridge
 *
 * ## Contract
 *
 * - `InstallIconThemes` finds the shipped extensions root on disk from the
 *   renderer environment, reads each theme extension's `package.json`, and
 *   appends its `contributes.iconThemes` / `contributes.productIconThemes`
 *   through the registry's `onThemes` even when the extension registry
 *   contributed nothing.
 * - `%key%` labels resolve through `package.nls.json`; theme ids use the
 *   manifest publisher/name (`vscode.vscode-theme-seti-vs-seti`).
 * - The registry change event fires with the added themes and
 *   `restoreFileIconTheme` / `restoreProductIconTheme` run once.
 * - An extension already present in the registry is skipped, and a missing
 *   root returns `[]` without claiming the bootstrap flag.
 * - `MUST` fail on any missing registration, unresolved label or duplicate.
 *
 * ## Limits
 *
 * - Uses fake URI/file/registry objects; the real workbench theme service and
 *   disk are not executed.
 */

import { afterEach, describe, expect, it, vi } from "vitest";

import InstallIconThemes from "../Source/Function/Sky/Bridge/InstallIconThemes.js";

import { CreateFakeURI } from "./FakeBridge.js";

const Root = "C:/App/Static/extensions";

/** Build a recording theme registry whose `onThemes` mirrors the real one. */
const CreateRegistry = () => {

	const Registry: any = {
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
	};

	return Registry;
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

/** The shipped theme manifests used by the tests. */
const Manifests: Record<string, string> = {

	"theme-defaults/package.json": JSON.stringify({
		contributes: {
			iconThemes: [
				{
					id: "vs-minimal",

					label: "%minimalIconThemeLabel%",

					path: "./fileicons/vs_minimal-icon-theme.json",
				},
			],

			productIconThemes: [
				{
					id: "vscode-codicons",

					label: "%productIconThemeLabel%",

					path: "./producticons/codicons.json",
				},
			],

			themes: [
				{
					id: "Dark 2026",

					label: "%dark2026ThemeLabel%",

					path: "./themes/2026-dark.json",

					uiTheme: "vs-dark",
				},
			],
		},

		name: "theme-defaults",

		publisher: "vscode",
	}),

	"theme-defaults/package.nls.json": JSON.stringify({
		dark2026ThemeLabel: "Dark 2026",

		minimalIconThemeLabel: "Minimal (Visual Studio Code)",

		productIconThemeLabel: "Default Product Icons",
	}),

	"theme-modern-icons/package.json": JSON.stringify({
		contributes: {
			iconThemes: [
				{
					id: "vscode-modern-icons",

					label: "VS Code Modern Icons",

					path: "./fileicons/vscode-modern-icons-icon-theme.json",
				},

				{
					id: "vscode-modern-color-icons",

					label: "VS Code Modern Color Icons",

					path: "./fileicons/vscode-modern-color-icons-icon-theme.json",
				},
			],
		},

		name: "vscode-modern-icons",

		publisher: "vscode",
	}),

	"theme-seti/package.json": JSON.stringify({
		contributes: {
			iconThemes: [
				{
					id: "vs-seti",

					label: "%themeLabel%",

					path: "./icons/vs-seti-icon-theme.json",
				},
			],
		},

		name: "vscode-theme-seti",

		publisher: "vscode",
	}),

	"theme-seti/package.nls.json": JSON.stringify({
		themeLabel: "Seti (Visual Studio Code)",
	}),
};

/** Prefix the manifests with the on-disk extensions root. */
const FilesAt = (Prefix: string): Record<string, string> =>
	Object.fromEntries(
		Object.entries(Manifests).map(([Key, Value]) => [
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
	it("registers the built-in color, file and product themes without extensions", async () => {
		const {
			Services,
			File,
			ColorRegistry,
			FileRegistry,
			ProductRegistry,
			Theme,
		} = CreateServices(FilesAt(Root));

		const Registered = await InstallIconThemes({
			GetServices: () => Services,
		});

		expect(Registered).toEqual([
			"vscode.vscode-theme-seti-vs-seti",

			"vscode.theme-defaults-Dark 2026",

			"vscode.theme-defaults-vs-minimal",

			"vscode.theme-defaults-vscode-codicons",

			"vscode.vscode-modern-icons-vscode-modern-icons",

			"vscode.vscode-modern-icons-vscode-modern-color-icons",
		]);

		expect(
			FileRegistry.extensionThemes.map((Theme: any) => [
				Theme.settingsId,

				Theme.label,
			]),
		).toEqual([
			["vs-seti", "Seti (Visual Studio Code)"],

			["vs-minimal", "Minimal (Visual Studio Code)"],

			["vscode-modern-icons", "VS Code Modern Icons"],

			["vscode-modern-color-icons", "VS Code Modern Color Icons"],
		]);

		expect(FileRegistry.extensionThemes[0].location.path).toBe(
			`/${Root}/theme-seti/./icons/vs-seti-icon-theme.json`,
		);

		expect(FileRegistry.extensionThemes[0].extensionData.extensionId).toBe(
			"vscode.vscode-theme-seti",
		);

		expect(ProductRegistry.extensionThemes).toHaveLength(1);

		expect(ProductRegistry.extensionThemes[0]).toMatchObject({
			id: "vscode.theme-defaults-vscode-codicons",

			label: "Default Product Icons",
		});

		expect(ColorRegistry.extensionThemes).toHaveLength(1);

		expect(ColorRegistry.extensionThemes[0]).toMatchObject({
			id: "vscode.theme-defaults-Dark 2026",

			label: "Dark 2026",
		});

		expect(ColorRegistry.onDidChangeEmitter.fire).toHaveBeenCalledTimes(1);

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

		expect(File.readFile).toHaveBeenCalled();

		// A second call is an idempotent no-op.
		await expect(
			InstallIconThemes({ GetServices: () => Services }),
		).resolves.toEqual([]);
	});

	it("skips an extension the real extension registry already registered", async () => {
		const { Services, FileRegistry } = CreateServices(FilesAt(Root), {
			ExistingFileExtensionId: "vscode.vscode-theme-seti",
		});

		const Registered = await InstallIconThemes({
			GetServices: () => Services,
		});

		expect(Registered).not.toContain("vscode.vscode-theme-seti-vs-seti");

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
