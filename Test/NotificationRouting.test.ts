/**
 * # Sky/Test/NotificationRouting.test.ts: static wiring gate for legacy notification routing
 *
 * @module Test/NotificationRouting
 *
 * ## Contract
 *
 * - `GenericNotification/Dispatcher` routes `register_scm_provider`,
 *   `register_scm_resource_group`, `update_scm_group` and
 *   `unregister_scm_provider` through the SCM handlers before the generic
 *   `register_*` language-provider branch.
 * - `outputChannel.hide` routes to `OutputHide`, which marks the channel
 *   hidden and emits `sky://output/hide` with `{ channel }`; `output.reveal`
 *   is an alias of `output.show`.
 * - `debug.addBreakpoints` / `debug.removeBreakpoints` fan back to
 *   `cocoon-main` as `$onDidChangeBreakpoints` with `{ added, changed: [],
 *   removed }`.
 * - `debug.removeBreakpoints` matches by preserved id first, then URI +
 *   1-based line + 0-based column for source breakpoints, function name plus
 *   condition/hitCondition, and data id/label; Mountain's emitters carry the
 *   matching `id`, `line`/`character`, `lineNumber`/`column` and `location`.
 * - `terminal.resize` routes to `TerminalResize` (legacy terminal id and
 *   dimension aliases).
 * - The channel mirrors agree on `sky://output/hide` and
 *   `sky://decorations/changed`.
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - Static source inspection only; it does not execute the dispatcher or the
 *   Sky event listeners.
 */

import fs from "node:fs";

import path from "node:path";

import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const Here = path.dirname(fileURLToPath(import.meta.url));

const LandRoot = path.resolve(Here, "../../..");

const Read = (Relative: string): string =>
	fs.readFileSync(path.join(LandRoot, Relative), "utf8");

const Dispatcher = Read(
	"Element/Mountain/Configuration/Source/RPC/CocoonService/GenericNotification/Dispatcher.rs",
);

const OutputHide = Read(
	"Element/Mountain/Configuration/Source/RPC/CocoonService/GenericNotification/SkyEmit/OutputHide.rs",
);

const DebugLifecycle = Read(
	"Element/Mountain/Configuration/Source/RPC/CocoonService/GenericNotification/SkyEmit/DebugLifecycle.rs",
);

const TerminalResize = Read(
	"Element/Mountain/Configuration/Source/RPC/CocoonService/GenericNotification/TerminalResize.rs",
);

const DebugBridge = Read(
	"Element/Sky/Source/Function/Sky/Bridge/InstallDebug.ts",
);

const DebugEffect = Read(
	"Element/Mountain/Configuration/Source/Track/Effect/CreateEffectForRequest/Debug.rs",
);

const SkyChannels = Read(
	"Element/Sky/Source/Function/Generated/SkyChannels.ts",
);

const WindEvent = Read("Element/Wind/Source/IPC/SkyEvent.ts");

const CommonEvent = Read("Element/Common/Configuration/Source/IPC/SkyEvent.rs");

const Wire = "sky://output/hide";

describe("legacy generic notification routing", () => {
	it("routes SCM notifications before the register_* language branch", () => {
		for (const Method of [
			"register_scm_provider",

			"register_scm_resource_group",

			"update_scm_group",

			"unregister_scm_provider",
		]) {
			expect(Dispatcher, Method).toContain(`"${Method}" => {`);
		}

		expect(Dispatcher).toContain("SCM::RegisterSCMProvider::Fn");

		expect(Dispatcher).toContain("SCM::RegisterSCMResourceGroup::Fn");

		expect(Dispatcher).toContain("SCM::UpdateSCMGroup::Fn");

		expect(Dispatcher).toContain("SCM::UnregisterSCMProvider::Fn");

		const Scm = Dispatcher.indexOf('"register_scm_provider" => {');

		const Language = Dispatcher.indexOf(
			"if IsLanguageProviderNotification(Method)",
		);

		expect(Scm).toBeGreaterThanOrEqual(0);

		expect(Language).toBeGreaterThan(Scm);
	});

	it("routes outputChannel.hide and output.reveal", () => {
		expect(Dispatcher).toContain('"outputChannel.hide"');

		expect(Dispatcher).toContain("SkyEmit::OutputHide::Fn");

		expect(Dispatcher).toContain('"output.reveal"');

		expect(Dispatcher).toContain("SkyEmit::OutputShow::Fn");

		expect(OutputHide).toContain('"sky://output/hide"');

		expect(OutputHide).toContain("Entry.SetVisibility(false);");

		expect(OutputHide).toContain('json!({ "channel": Channel })');

		expect(OutputHide).toContain('Key("name")');

		expect(OutputHide).toContain('Key("handle")');
	});

	it("fans breakpoint changes back to the ext host", () => {
		expect(DebugLifecycle).toContain('"$onDidChangeBreakpoints"');

		expect(DebugLifecycle).toContain('"added": Added');

		expect(DebugLifecycle).toContain('"changed": []');

		expect(DebugLifecycle).toContain('"removed": Removed');

		expect(DebugLifecycle).toContain(
			'Suffix == "addBreakpoints" || Suffix == "removeBreakpoints"',
		);

		expect(DebugLifecycle).toContain("SendNotificationToSideCar");
	});

	it("routes the terminal.resize alias and dimension aliases", () => {
		expect(Dispatcher).toContain('Method == "terminal.resize"');

		expect(Dispatcher).toContain("TerminalResize::Fn");

		expect(TerminalResize).toContain('"terminalId"');

		expect(TerminalResize).toContain('"terminal_id"');

		expect(TerminalResize).toContain('"columns"');

		expect(TerminalResize).toContain('"cols"');

		expect(TerminalResize).toContain(".unwrap_or(80)");

		expect(TerminalResize).toContain(".unwrap_or(24)");

		expect(TerminalResize).toContain('trim_start_matches("terminal:")');
	});

	it("channel mirrors agree on the output hide wire", () => {
		expect(SkyChannels).toContain(`"Name": "${Wire}"`);

		expect(WindEvent).toContain(`OutputHide: "${Wire}"`);

		expect(CommonEvent).toMatch(/OutputHide\s+=>\s+"sky:\/\/output\/hide"/);
	});

	it("channel mirrors agree on the decorations change wire", () => {
		const Decorations = "sky://decorations/changed";

		expect(SkyChannels).toContain(`"Name": "${Decorations}"`);

		expect(WindEvent).toContain(`DecorationsChanged: "${Decorations}"`);

		expect(CommonEvent).toMatch(
			/DecorationsChanged\s+=>\s+"sky:\/\/decorations\/changed"/,
		);
	});

	it("debug removeBreakpoints matches by id, then line and column", () => {
		for (const Marker of [
			"await Register(SkyEvent.DebugRemoveBreakpoints, (Payload: any) => {",

			"const BreakpointPosition = (",

			"Agnostic.lineNumber",

			"RawColumn - 1",

			"BpLine !== Position.Line + 1",

			"const MatchSource = (",

			"const MatchFunction = (Bp: any, Record: BreakpointRecord): boolean => {",

			"const MatchData = (Bp: any, Record: BreakpointRecord): boolean => {",

			"Bp?.getId?.() === Id",

			"RemoveIds.add(Found)",

			"RemoveFunctionIds.add(Found)",

			"RemoveDataIds.add(Found)",

			"DebugService.removeBreakpoints([...RemoveIds])",

			"DebugService.removeFunctionBreakpoints(Id)",

			"DebugService.removeDataBreakpoints(Id)",

			"functionName ?? Record?.name",

			"dataId ?? Record?.src?.dataId",
		]) {
			expect(DebugBridge, Marker).toContain(Marker);
		}

		for (const Marker of [
			'"sky://debug/addBreakpoints"',

			'"sky://debug/removeBreakpoints"',

			'"character": Character,',

			'"column": Character + 1,',

			'"line": LineNumber,',

			'"lineNumber": LineNumber + 1,',

			'"location": {',

			'Record["line"] = json!(ZeroLine);',

			'Record["lineNumber"] = json!(Entry.line);',

			'Record["character"] = json!(ZeroCharacter);',

			'Record["column"] = json!(Column);',
		]) {
			expect(DebugEffect, Marker).toContain(Marker);
		}
	});
});
