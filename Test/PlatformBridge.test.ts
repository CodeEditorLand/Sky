/**
 * # Sky/Test/PlatformBridge.test.ts: behavior and contract tests for the platform bridge paths.
 *
 * @module Test/PlatformBridge
 *
 * ## Contract
 *
 * - Cocoon's init-data helpers resolve the same language and URI scheme as
 *   Mountain and advance the `InitDataBuilt -> LanguageResolved ->
 *   UriSchemeResolved -> Delivered` lifecycle (`ResolveLanguage`,
 *   `ResolveUriScheme`, `CreateInitDataLifecycle`, `NormalizeInitData`).
 * - Window OpenUri: `WindowUI` routes external schemes straight to
 *   `NativeHost::OpenExternal` before any Sky UI request is built.
 * - Init data: `InitData.ResolveLanguage`/`ResolveUriScheme` mirror Mountain's
 *   `EnvironmentProvider` (`VSCODE_NLS_CONFIG`/`VSLANG`/`LC_ALL`/`LANG`,
 *   `ProductUrlProtocol`), `InitializationData` uses both, and the init-data
 *   lifecycle advances `InitDataBuilt -> LanguageResolved -> UriSchemeResolved
 *   -> Delivered`.
 * - `asExternalUri`: `Providers::AsExternalUri::Components` returns the shared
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
	ResolveUriScheme,
} from "../../Cocoon/Source/Protocol/InitData.js";

const Here = path.dirname(fileURLToPath(import.meta.url));

const LandRoot = path.resolve(Here, "../../..");

const Read = (Relative: string): string =>
	fs.readFileSync(path.join(LandRoot, Relative), "utf8");

const WindowUI = Read(
	"Element/Mountain/Configuration/Source/Track/Effect/CreateEffectForRequest/WindowUI.rs",
);

const InitData = Read("Element/Cocoon/Source/Protocol/InitData.ts");

const Port = Read(
	"Element/Cocoon/Source/Bootstrap/Implementation/Cocoon/Port.ts",
);

const EnvironmentProvider = Read(
	"Element/Mountain/Configuration/Source/Environment/EnvironmentProvider.rs",
);

const InitializationData = Read(
	"Element/Mountain/Configuration/Source/ProcessManagement/InitializationData.rs",
);

const AsExternalUri = Read(
	"Element/Mountain/Configuration/Source/RPC/CocoonService/GenericRequest/Providers/AsExternalUri.rs",
);

const HostMisc = Read(
	"Element/Mountain/Configuration/Source/IPC/WindServiceHandlers/NativeHost/HostMisc.rs",
);

const MaintainSign = Read(
	"Element/Maintain/Configuration/Source/Script/Sign.rs",
);

const MaintainNotarize = Read(
	"Element/Maintain/Configuration/Source/Script/Notarize.rs",
);

const MaintainUpdater = Read(
	"Element/Maintain/Configuration/Source/Script/Updater.rs",
);

const MaintainExport = Read(
	"Element/Maintain/Configuration/Source/Build/Export.rs",
);

const RestServer = Read("Element/Rest/Configuration/Source/Server.rs");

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
		await WithEnv({ ProductUrlProtocol: "Land-Dev" }, () => {
			expect(ResolveUriScheme({ urlProtocol: "fiddee" })).toBe(
				"land-dev",
			);
		});

		await WithEnv({ ProductUrlProtocol: undefined }, () => {
			expect(ResolveUriScheme({ urlProtocol: "MyApp" })).toBe("myapp");

			expect(ResolveUriScheme({ urlProtocol: "1bad" })).toBe("fiddee");

			expect(ResolveUriScheme()).toBe("fiddee");
		});
	});

	it("advances the init-data lifecycle forward only", () => {
		const Lifecycle = CreateInitDataLifecycle();

		expect(Lifecycle.Phase()).toBe("InitDataBuilt");

		expect(Lifecycle.Advance()).toBe("LanguageResolved");

		expect(Lifecycle.Advance()).toBe("UriSchemeResolved");

		expect(Lifecycle.Advance()).toBe("Delivered");

		expect(Lifecycle.Transitions()).toEqual([
			"InitDataBuilt",

			"LanguageResolved",

			"UriSchemeResolved",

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
			"fn IsExternalOpenScheme(Scheme:&str) -> bool {",

			'| "ftps" | "tel" | "callto" | "sms"',

			'"Window.OpenUri" | "openUri" => {',

			"if IsExternalOpenScheme(&Scheme) {",

			"crate::IPC::WindServiceHandlers::NativeHost::OpenExternal::Fn(",

			"Ok(json!(Opened)),",

			"Ok(json!(true)),",

			"Ok(json!(false))",

			'"sky://editor/openDocument"',

			"SendUserInterfaceRequest(",
		]) {
			expect(WindowUI, Marker).toContain(Marker);
		}

		const Arm = WindowUI.indexOf('"Window.OpenUri" | "openUri" => {');

		const External = WindowUI.indexOf(
			"if IsExternalOpenScheme(&Scheme) {",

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
			"export function ResolveLanguage(Configured?: unknown): string {",

			'const Nls = process.env["VSCODE_NLS_CONFIG"];',

			'const Vslang = process.env["VSLANG"];',

			'const LcAll = process.env["LC_ALL"];',

			'const Lang = process.env["LANG"];',

			"export function ResolveUriScheme(Product?: any): string {",

			'const FromEnv = process.env["ProductUrlProtocol"];',

			"export type InitDataPhase =",

			'"LanguageResolved"',

			'"UriSchemeResolved"',

			'"Delivered"',

			"export function CreateInitDataLifecycle(): InitDataLifecycle {",

			"Environment.appLanguage = ResolveLanguage(Environment.appLanguage);",

			"Environment.appUriScheme = ResolveUriSchemeValue(",
		]) {
			expect(InitData, Marker).toContain(Marker);
		}

		for (const Marker of [
			"pub fn NormalizeLanguage(Raw:&str) -> String {",

			"pub fn ResolveLanguage(Configured:Option<&str>) -> String {",

			'if let Ok(Config) = std::env::var("VSCODE_NLS_CONFIG") {',

			'for Key in ["VSLANG", "LC_ALL", "LANG"] {',

			"pub fn ResolveUriScheme() -> String {",

			'Resolve("ProductUrlProtocol")',
		]) {
			expect(EnvironmentProvider, Marker).toContain(Marker);
		}

		for (const Marker of [
			'"appUriScheme": crate::Environment::MountainEnvironment::EnvironmentProvider::ResolveUriScheme(),',

			"crate::Environment::MountainEnvironment::EnvironmentProvider::ResolveLanguage(",
		]) {
			expect(InitializationData, Marker).toContain(Marker);
		}
	});

	it("asExternalUri returns Components with tunnel resolution", () => {
		for (const Marker of [
			"pub fn Components(Resolved:&Url) -> Value {",

			'"authority": Resolved.authority(),',

			'"fragment": Resolved.fragment().unwrap_or(""),',

			'"path": Resolved.path(),',

			'"query": Resolved.query().unwrap_or(""),',

			'"scheme": Resolved.scheme(),',

			'"uri": Resolved.as_str(),',

			"pub async fn ResolveWithTunnel(",

			"pub fn Resolve(",
		]) {
			expect(AsExternalUri, Marker).toContain(Marker);
		}
	});

	it("HostMisc uses notify-send", () => {
		for (const Marker of [
			'std::process::Command::new("notify-send")',

			'Command.args(["--app-name", "Land", "--", Title]);',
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
			"fn Minisign_Key_Id(Decoded:&[u8]) -> Option<([u8; 2], [u8; 8])> {",

			"binary.updater.pubkey is not a minisign public key; cannot \\",

			"let (_, SignatureId) = Minisign_Key_Id(&SignatureBytes)",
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
