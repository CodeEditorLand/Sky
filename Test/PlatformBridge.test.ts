/**
 * # Sky/Test/PlatformBridge.test.ts: behavior and contract tests for the platform bridge paths.
 *
 * @module Test/PlatformBridge
 *
 * ## Contract
 *
 * - Cocoon's init-data helpers resolve the same language and URI scheme as
 *   Mountain and advance the `InitDataBuilt -> LanguageResolved ->
 *   URISchemeResolved -> Delivered` lifecycle (`ResolveLanguage`,
 *   `ResolveURIScheme`, `CreateInitDataLifecycle`, `NormalizeInitData`).
 * - Window OpenUri: `WindowUI` routes external schemes straight to
 *   `NativeHost::OpenExternal` before any Sky UI request is built.
 * - Init data: `InitData.ResolveLanguage`/`ResolveURIScheme` mirror Mountain's
 *   `EnvironmentProvider` (`VSCODE_NLS_CONFIG`/`VSLANG`/`LC_ALL`/`LANG`,
 *   `ProductURLProtocol`), `InitializationData` uses both, and the init-data
 *   lifecycle advances `InitDataBuilt -> LanguageResolved -> URISchemeResolved
 *   -> Delivered`.
 * - `asExternalUri`: `Providers::AsExternalURI::Components` returns the shared
 *   `{ scheme, authority, path, query, fragment, uri }` reply and
 *   `ResolveWithTunnel` rewrites loopback URIs through existing or on-demand
 *   tunnels.
 * - HostMisc: Linux `nativeHost:showToast` runs
 *   `notify-send --app-name Land`.
 * - Distribution/security: Maintain signs by certificate-store thumbprint
 *   (`signtool /sha1`), notarizes with an App Store Connect API key
 *   (`notarytool --key --key-id --issuer`), and verifies updater `.sig`
 *   minisign key ids before publish; Cocoon's port close calls
 *   `ResetRelayState`; Rest omits the stub `vsda` and prints `vsda\tomitted`.
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - The init-data helpers run in-process; Mountain, Maintain, Rest and the
 *   remaining Cocoon paths are pinned by source contract checks only.
 */

import fs from "node:fs";

import path from "node:path";

import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
	CreateInitDataLifecycle,
	NormalizeInitData,
	ResolveLanguage,
	ResolveURIScheme,
} from "../../Cocoon/Source/Protocol/InitData.js";

const Here = path.dirname(fileURLToPath(import.meta.url));

const LandRoot = path.resolve(Here, "../../..");

const Read = (Relative: string): string =>
	fs.readFileSync(path.join(LandRoot, Relative), "utf8");

/** Reads `<Relative>.rs` plus every `.rs` file under `<Relative>/` in sorted order. */
const ReadTree = (Relative: string): string => {

	const Files: string[] = [];

	const File = path.join(LandRoot, `${Relative}.rs`);

	if (fs.existsSync(File)) {
		Files.push(File);
	}

	const Tree = path.join(LandRoot, Relative);

	if (fs.existsSync(Tree) && fs.statSync(Tree).isDirectory()) {
		const Walk = (Dir: string): void => {
			for (const Entry of fs.readdirSync(Dir, { withFileTypes: true })) {
				const At = path.join(Dir, Entry.name);

				if (Entry.isDirectory()) {
					Walk(At);
				} else if (Entry.isFile() && Entry.name.endsWith(".rs")) {
					Files.push(At);
				}
			}
		};

		Walk(Tree);
	}

	Files.sort();

	return Files.map((At) => fs.readFileSync(At, "utf8")).join("\n");
};

const WindowUI = ReadTree(
	"Element/Mountain/Configuration/Source/Track/Effect/CreateEffectForRequest/WindowUI",
);

const InitData = [
	Read(
		"Element/Cocoon/Source/Protocol/InitData/Function/Language/ResolveLanguage.ts",
	),

	Read(
		"Element/Cocoon/Source/Protocol/InitData/Function/URI/ResolveURIScheme.ts",
	),

	Read("Element/Cocoon/Source/Protocol/InitData/Type/InitDataPhase.ts"),

	Read(
		"Element/Cocoon/Source/Protocol/InitData/Function/Lifecycle/CreateInitDataLifecycle.ts",
	),

	Read(
		"Element/Cocoon/Source/Protocol/InitData/Function/Normalize/NormalizeInitData.ts",
	),
].join("\n");

const Port = Read(
	"Element/Cocoon/Source/Bootstrap/Implementation/Cocoon/Port/Function/RunPort.ts",
);

const EnvironmentProvider = [
	Read(
		"Element/Mountain/Configuration/Source/Environment/Core/EnvironmentProvider/Identity/NormalizeLanguage.rs",
	),

	Read(
		"Element/Mountain/Configuration/Source/Environment/Core/EnvironmentProvider/Identity/ResolveLanguage.rs",
	),

	Read(
		"Element/Mountain/Configuration/Source/Environment/Core/EnvironmentProvider/Identity/ResolveURIScheme.rs",
	),
].join("\n");

const InitializationData = [
	Read(
		"Element/Mountain/Configuration/Source/ProcessManagement/InitializationData/ExtensionHost/ConstructExtensionHostInitializationData.rs",
	),

	Read(
		"Element/Mountain/Configuration/Source/ProcessManagement/InitializationData/Sandbox/SandboxLanguage.rs",
	),
].join("\n");

const AsExternalURI = [
	Read(
		"Element/Mountain/Configuration/Source/RPC/Cocoon/CocoonService/Protocol/GenericRequest/Providers/AsExternalURI/Resolution/Components.rs",
	),

	Read(
		"Element/Mountain/Configuration/Source/RPC/Cocoon/CocoonService/Protocol/GenericRequest/Providers/AsExternalURI/Resolution/ResolveWithTunnel.rs",
	),

	Read(
		"Element/Mountain/Configuration/Source/RPC/Cocoon/CocoonService/Protocol/GenericRequest/Providers/AsExternalURI/Resolution/Resolve.rs",
	),
].join("\n");

const HostMisc = Read(
	"Element/Mountain/Configuration/Source/IPC/WindServiceHandlers/Native/NativeHost/Host/Process/HostMisc/Platform/Linux_Toast.rs",
);

const MaintainSign = [
	Read("Element/Maintain/Configuration/Source/Script/Release/Sign.rs"),

	Read(
		"Element/Maintain/Configuration/Source/Script/Release/Sign/Host/Windows.rs",
	),
].join("\n");

const MaintainNotarize = Read(
	"Element/Maintain/Configuration/Source/Script/Release/Notarize.rs",
);

const MaintainUpdater = [
	Read("Element/Maintain/Configuration/Source/Script/Release/Updater.rs"),

	Read(
		"Element/Maintain/Configuration/Source/Script/Release/Updater/Decode/Minisign_Key_ID.rs",
	),

	Read(
		"Element/Maintain/Configuration/Source/Script/Release/Updater/Decode/Verify_Signature.rs",
	),
].join("\n");

const MaintainExport = [
	Read("Element/Maintain/Configuration/Source/Build/Driver/Export.rs"),

	Read(
		"Element/Maintain/Configuration/Source/Build/Driver/Export/Distribution/Verify_Distribution.rs",
	),
].join("\n");

const RestServer = Read("Element/Rest/Configuration/Source/Server/Run/Fn.rs");

/** Run `Body` with the listed environment keys set to `Values` (undefined clears). */
const WithEnv = async (
	Values: Record<string, string | undefined>,

	Body: () => void | Promise<void>,
): Promise<void> => {

	const Saved: Record<string, string | undefined> = {};

	for (const Key of Object.keys(Values)) {
		Saved[Key] = process.env[Key];

		if (Values[Key] === undefined) delete process.env[Key];

		else process.env[Key] = Values[Key];
	}

	try {
		await Body();
	} finally {
		for (const Key of Object.keys(Values)) {
			if (Saved[Key] === undefined) delete process.env[Key];

			else process.env[Key] = Saved[Key];
		}
	}
};

describe("init-data language and URI scheme behavior", () => {
	it("resolves the configured locale, NLS config, VSLANG, LC_ALL and LANG", async () => {
		await WithEnv(
			{
				LANG: "C",

				LC_ALL: "pt_BR.UTF-8",

				VSCODE_NLS_CONFIG: undefined,

				VSLANG: "fr_FR",
			},

			() => {
				expect(ResolveLanguage("de_DE.UTF-8")).toBe("de");

				expect(ResolveLanguage("zh_CN.UTF-8")).toBe("zh-cn");

				expect(ResolveLanguage("en_US")).toBe("en");

				expect(ResolveLanguage("C")).toBe("en");

				expect(ResolveLanguage()).toBe("fr");
			},
		);

		await WithEnv(
			{
				LANG: "C",

				LC_ALL: "pt_BR.UTF-8",

				VSCODE_NLS_CONFIG: JSON.stringify({
					resolvedLanguage: "zh_CN",
				}),

				VSLANG: "fr_FR",
			},

			() => {
				expect(ResolveLanguage()).toBe("zh-cn");
			},
		);

		await WithEnv(
			{
				LANG: "C",

				LC_ALL: "pt_BR.UTF-8",

				VSCODE_NLS_CONFIG: undefined,

				VSLANG: undefined,
			},

			() => {
				expect(ResolveLanguage()).toBe("pt-br");
			},
		);

		await WithEnv(
			{
				LANG: "C",

				LC_ALL: undefined,

				VSCODE_NLS_CONFIG: undefined,

				VSLANG: undefined,
			},

			() => {
				expect(ResolveLanguage()).toBe("en");
			},
		);
	});

	it("resolves the product URI scheme with the runtime override first", async () => {
		await WithEnv({ ProductURLProtocol: "Land-Dev" }, () => {
			expect(ResolveURIScheme({ urlProtocol: "fiddee" })).toBe(
				"land-dev",
			);
		});

		await WithEnv({ ProductURLProtocol: undefined }, () => {
			expect(ResolveURIScheme({ urlProtocol: "MyApp" })).toBe("myapp");

			expect(ResolveURIScheme({ urlProtocol: "1bad" })).toBe("fiddee");

			expect(ResolveURIScheme()).toBe("fiddee");
		});
	});

	it("advances the init-data lifecycle forward only", () => {
		const Lifecycle = CreateInitDataLifecycle();

		expect(Lifecycle.Phase()).toBe("InitDataBuilt");

		expect(Lifecycle.Advance()).toBe("LanguageResolved");

		expect(Lifecycle.Advance()).toBe("URISchemeResolved");

		expect(Lifecycle.Advance()).toBe("Delivered");

		expect(Lifecycle.Transitions()).toEqual([
			"InitDataBuilt",

			"LanguageResolved",

			"URISchemeResolved",

			"Delivered",
		]);

		expect(() => Lifecycle.Advance()).toThrow(
			/Cocoon:InitData:InvalidTransition:Delivered/,
		);
	});

	it("normalizes environment language/scheme and forces autoStart off", () => {
		const Normalized = NormalizeInitData(
			{
				autoStart: true,

				environment: {
					appLanguage: "de_DE.UTF-8",

					appUriScheme: "Land",
				},
			},

			{ urlProtocol: "fiddee" },
		);

		expect(Normalized.autoStart).toBe(false);

		expect(Normalized.environment.appLanguage).toBe("de");

		expect(Normalized.environment.appUriScheme).toBe("land");

		const WithoutEnvironment = NormalizeInitData({ autoStart: true });

		expect(WithoutEnvironment.autoStart).toBe(false);

		expect(WithoutEnvironment.environment).toBeUndefined();
	});
});

describe("Sky platform bridge wiring", () => {
	it("routes WindowUI OpenUri external schemes straight to OpenExternal", () => {
		for (const Marker of [
			"pub fn Fn(Scheme:&str) -> bool {",

			'| "ftps"',

			'| "tel"',

			'| "callto"',

			'| "sms"',

			'"Window.OpenUri" | "openUri" => {',

			"if super::OpenURI::IsExternalOpenScheme::Fn(&Scheme) {",

			"crate::IPC::WindServiceHandlers::Native::NativeHost::Shell::Open::OpenExternal::Dispatch::Fn::Fn(",

			"Ok(json!(Opened)),",

			"Ok(json!(true)),",

			"Ok(json!(false))",

			'"sky://editor/openDocument"',

			"SendUserInterfaceRequest::Fn(",
		]) {
			expect(WindowUI, Marker).toContain(Marker);
		}

		const Arm = WindowUI.indexOf('"Window.OpenUri" | "openUri" => {');

		const External = WindowUI.indexOf(
			"if super::OpenURI::IsExternalOpenScheme::Fn(&Scheme) {",

			Arm,
		);

		const Editor = WindowUI.indexOf(
			'"sky://editor/openDocument"',

			Arm,
		);

		expect(Arm).toBeGreaterThanOrEqual(0);

		expect(External).toBeGreaterThan(Arm);

		expect(Editor).toBeGreaterThan(External);

		// The external branch returns before the Sky UI request is built.
		const ExternalReturn = WindowUI.indexOf("Ok(json!(false))", External);

		expect(ExternalReturn).toBeGreaterThan(External);

		expect(Editor).toBeGreaterThan(ExternalReturn);
	});

	it("init data resolves language and uriScheme and advances the lifecycle", () => {
		for (const Marker of [
			"export default (Configured?: unknown): string => {",

			'const NLS = process.env["VSCODE_NLS_CONFIG"];',

			'const Vslang = process.env["VSLANG"];',

			'const LcAll = process.env["LC_ALL"];',

			'const Lang = process.env["LANG"];',

			"export default (Product?: any): string => {",

			'const FromEnv = process.env["ProductURLProtocol"];',

			"type Type =",

			'"LanguageResolved"',

			'"URISchemeResolved"',

			'"Delivered"',

			"export default (): InitDataLifecycle => {",

			"Environment.appLanguage = ResolveLanguage(Environment.appLanguage);",

			"Environment.appUriScheme = ResolveURISchemeValue(",
		]) {
			expect(InitData, Marker).toContain(Marker);
		}

		for (const Marker of [
			"pub fn Fn(Raw:&str) -> String {",

			"pub fn Fn(Configured:Option<&str>) -> String {",

			"Common::Localization::NormalizeLanguage(Raw)",

			"Common::Localization::ResolveLanguage(Chosen, &Environment, None)",

			"Hosted::Environment::Read::String(",

			"pub fn Fn() -> String {",

			'Resolve("ProductURLProtocol")',
		]) {
			expect(EnvironmentProvider, Marker).toContain(Marker);
		}

		for (const Marker of [
			'"appUriScheme": crate::Environment::MountainEnvironment::EnvironmentProvider::Identity::ResolveURIScheme::Fn(),',

			"crate::Environment::MountainEnvironment::EnvironmentProvider::Identity::ResolveLanguage::Fn(",
		]) {
			expect(InitializationData, Marker).toContain(Marker);
		}
	});

	it("asExternalUri returns Components with tunnel resolution", () => {
		for (const Marker of [
			"pub fn Fn(Resolved:&Url) -> Value {",

			'"authority": Resolved.authority(),',

			'"fragment": Resolved.fragment().unwrap_or(""),',

			'"path": Resolved.path(),',

			'"query": Resolved.query().unwrap_or(""),',

			'"scheme": Resolved.scheme(),',

			'"uri": Resolved.as_str(),',

			"pub async fn Fn(",

			"pub fn Fn(",
		]) {
			expect(AsExternalURI, Marker).toContain(Marker);
		}
	});

	it("HostMisc uses notify-send", () => {
		for (const Marker of [
			'Hosted::Process::Specification::New("notify-send")',

			'"--app-name",',

			'"Land",',

			"Hosted::Process::Run::Block(",
		]) {
			expect(HostMisc, Marker).toContain(Marker);
		}
	});

	it("Maintain security, Relay reset and Rest vsda omission stay wired", () => {
		for (const Marker of [
			"binary.sign.windows.thumbprint",

			'Arguments.push("/sha1".to_string());',
		]) {
			expect(MaintainSign, Marker).toContain(Marker);
		}

		for (const Marker of [
			'"--key".to_string(),',

			'"--key-id".to_string(),',

			"binary.notarize.macos.key_path is not set; API-key \\",

			'"notarytool".to_string(),',
		]) {
			expect(MaintainNotarize, Marker).toContain(Marker);
		}

		for (const Marker of [
			"pub(crate) fn Fn(Decoded:&[u8]) -> Option<([u8; 2], [u8; 8])> {",

			"binary.updater.pubkey is not a minisign public key; cannot \\",

			"Minisign_Key_ID::Fn(\n\t\t\t&SignatureBytes,\n\t\t)",
		]) {
			expect(MaintainUpdater, Marker).toContain(Marker);
		}

		for (const Marker of [
			"binary.sign.windows.thumbprint",

			"binary.notarize.macos is configured",
		]) {
			expect(MaintainExport, Marker).toContain(Marker);
		}

		expect(Port).toContain("ResetRelayState();");

		for (const Marker of [
			'if Each.Name == "vsda" {',

			'"vsda\\tomitted\\tworkspace vsda is a stub (no validator/signer \\',
		]) {
			expect(RestServer, Marker).toContain(Marker);
		}
	});
});
