/**
 * # Sky/Test/NotificationRouting.test.ts: behavior tests for debug breakpoint routing and legacy notification contracts.
 *
 * @module Test/NotificationRouting
 *
 * ## Contract
 *
 * - `InstallDebug` registers the debug relay channels and the two dedicated
 *   breakpoint channels.
 * - `sky://debug/addBreakpoints` relays `cel:debug:addBreakpoints` and feeds
 *   the workbench `IDebugService`: source records go to
 *   `addBreakpoints(uri, rawBreakpoints)` with 1-based `lineNumber`/`column`
 *   and the preserved `id`, function records to
 *   `addFunctionBreakpoint(opts, id)` and data records to
 *   `addDataBreakpoint(opts, id)`.
 * - `sky://debug/removeBreakpoints` relays `cel:debug:removeBreakpoints` and
 *   removes only matching model breakpoints: by preserved id, else by
 *   URI + line + column (source), function name + condition/hitCondition, or
 *   data id/label; it calls `removeBreakpoints(ids)`,
 *   `removeFunctionBreakpoints(id)` and `removeDataBreakpoints(id)`.
 * - Mountain's generic notification dispatcher routes SCM notifications
 *   before the `register_*` language branch, routes `outputChannel.hide` /
 *   `output.reveal`, fans breakpoint changes back as
 *   `$onDidChangeBreakpoints`, and routes `terminal.resize` (cross-package
 *   source contract checks; Mountain is not executed from Sky's test runner).
 * - The channel mirrors agree on `sky://output/hide` and
 *   `sky://decorations/changed`.
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - The fake debug service returns fixed model breakpoints; the real debug
 *   model and gutter decorations are not executed.
 */

import fs from "node:fs";

import path from "node:path";

import { fileURLToPath } from "node:url";

import { describe, expect, it, vi } from "vitest";

import InstallDebug from "../Source/Function/Sky/Bridge/InstallDebug.js";

import {
	CreateFakeBridge,
	CreateFakeURI,
	Flush,
	InstallFakeDOM,
	InstallFakeServices,
} from "./FakeBridge.js";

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

const Dispatcher = Read(
	"Element/Mountain/Configuration/Source/RPC/Cocoon/CocoonService/Protocol/GenericNotification/Dispatcher.rs",
);

// The dotted output aliases (`outputChannel.hide`, `output.reveal`) resolve
// through the `SkyEmitHandlers` table owned by the dispatcher directory.
const SkyEmitHandlers = Read(
	"Element/Mountain/Configuration/Source/RPC/Cocoon/CocoonService/Protocol/GenericNotification/Dispatcher/SkyEmitHandlers.rs",
);

const OutputHide = Read(
	"Element/Mountain/Configuration/Source/RPC/Cocoon/CocoonService/Protocol/GenericNotification/SkyEmit/Output/OutputHide.rs",
);

const DebugLifecycle = Read(
	"Element/Mountain/Configuration/Source/RPC/Cocoon/CocoonService/Protocol/GenericNotification/SkyEmit/Lifecycle/DebugLifecycle.rs",
);

const TerminalResize = ReadTree(
	"Element/Mountain/Configuration/Source/RPC/Cocoon/CocoonService/Protocol/GenericNotification/TerminalResize",
);

const DebugEffect = ReadTree(
	"Element/Mountain/Configuration/Source/Track/Effect/CreateEffectForRequest/Debug",
);

const SkyChannels = Read(
	"Element/Sky/Source/Function/Generated/SkyChannels.ts",
);

const WindEvent = Read("Element/Wind/Source/IPC/SkyEvent.ts");

const CommonEvent = Read(
	"Element/Common/Configuration/Source/Workbench/IPC/SkyEvent.rs",
);

/** Build a fake debug model and service. */
const BuildDebug = () => {
	const SourceBp = {
		column: 3,

		getId: () => "s1",

		lineNumber: 5,

		uri: { toString: () => "file:///a.ts" },
	};

	const FunctionBp = {
		condition: "x",

		getId: () => "f1",

		hitCondition: "2",

		name: "fn",
	};

	const DataBp = {
		description: "label",

		getId: () => "d1",

		src: { dataId: "var1" },
	};

	const Model = {
		getBreakpoints: vi.fn(() => [SourceBp]),

		getDataBreakpoints: vi.fn(() => [DataBp]),

		getFunctionBreakpoints: vi.fn(() => [FunctionBp]),
	};

	const DebugService = {
		addBreakpoints: vi.fn(),

		addDataBreakpoint: vi.fn(),

		addFunctionBreakpoint: vi.fn(),

		getModel: vi.fn(() => Model),

		removeBreakpoints: vi.fn(),

		removeDataBreakpoints: vi.fn(),

		removeFunctionBreakpoints: vi.fn(),
	};

	return { DataBp, DebugService, FunctionBp, Model, SourceBp };
};

describe("debug breakpoint routing behavior", () => {
	it("registers the debug channels and removes matching source/function/data breakpoints", async () => {
		const { Dispatched } = InstallFakeDOM();

		const { DebugService } = BuildDebug();

		const Services: Record<string, unknown> = {
			Debug: DebugService,

			URI: CreateFakeURI(),
		};

		InstallFakeServices(Services);

		const Bridge = CreateFakeBridge();

		await InstallDebug({
			GetServices: () => Services,

			Register: Bridge.Register,
		});

		for (const Channel of [
			"sky://debug/addBreakpoints",

			"sky://debug/removeBreakpoints",

			"sky://debug/sessionStart",

			"sky://debug/sessionEnd",

			"sky://debug/consoleAppend",

			"sky://debug/dap-message",

			"sky://customEditor/saved",
		]) {
			expect(Bridge.Channels.has(Channel), Channel).toBe(true);
		}

		await Bridge.Emit("sky://debug/removeBreakpoints", [
			{ character: 2, line: 4, type: "source", uri: "file:///a.ts" },

			{
				condition: "x",

				functionName: "fn",

				hitCondition: "2",

				type: "function",
			},

			{ dataId: "var1", type: "data" },
		]);

		await Flush();

		expect(DebugService.removeBreakpoints).toHaveBeenCalledWith(["s1"]);

		expect(DebugService.removeFunctionBreakpoints).toHaveBeenCalledWith(
			"f1",
		);

		expect(DebugService.removeDataBreakpoints).toHaveBeenCalledWith("d1");

		expect(
			Dispatched.some(
				(Event) =>
					Event.Target === "document" &&
					Event.Type === "cel:debug:removeBreakpoints",
			),
		).toBe(true);
	});

	it("adds source, function and data breakpoints with 1-based positions", async () => {
		const { Dispatched } = InstallFakeDOM();

		const { DebugService } = BuildDebug();

		const Services: Record<string, unknown> = {
			Debug: DebugService,

			URI: CreateFakeURI(),
		};

		InstallFakeServices(Services);

		const Bridge = CreateFakeBridge();

		await InstallDebug({
			GetServices: () => Services,

			Register: Bridge.Register,
		});

		await Bridge.Emit("sky://debug/addBreakpoints", [
			{
				character: 2,

				id: "s1",

				line: 4,

				type: "source",

				uri: "file:///a.ts",
			},

			{ functionName: "fn", id: "f1", type: "function" },

			{ dataId: "var1", id: "d1", label: "label", type: "data" },
		]);

		await Flush();

		expect(DebugService.addBreakpoints).toHaveBeenCalledTimes(1);

		const [URI, Raw] = DebugService.addBreakpoints.mock.calls[0]!;

		expect(URI.path).toBe("/a.ts");

		expect(Raw[0]).toMatchObject({
			column: 3,

			enabled: true,

			id: "s1",

			lineNumber: 5,
		});

		expect(DebugService.addFunctionBreakpoint).toHaveBeenCalledWith(
			expect.objectContaining({ enabled: true, name: "fn" }),

			"f1",
		);

		expect(DebugService.addDataBreakpoint).toHaveBeenCalledWith(
			expect.objectContaining({
				description: "label",

				src: { dataId: "var1", type: 0 },
			}),

			"d1",
		);

		expect(
			Dispatched.some(
				(Event) =>
					Event.Target === "document" &&
					Event.Type === "cel:debug:addBreakpoints",
			),
		).toBe(true);
	});

	it("Mountain's emitter carries matching id/line/character fields", () => {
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

describe("legacy generic notification routing contracts", () => {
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

		const SCM = Dispatcher.indexOf('"register_scm_provider" => {');

		const Language = Dispatcher.indexOf(
			"if IsLanguageProviderNotification::Fn(Method)",
		);

		expect(SCM).toBeGreaterThanOrEqual(0);

		expect(Language).toBeGreaterThan(SCM);
	});

	it("routes outputChannel.hide and output.reveal", () => {
		expect(Dispatcher).toContain("SkyEmitHandlers");

		expect(SkyEmitHandlers).toContain('"outputChannel.hide"');

		expect(SkyEmitHandlers).toContain("SkyEmit::OutputHide::Fn");

		expect(SkyEmitHandlers).toContain('"output.reveal"');

		expect(SkyEmitHandlers).toContain("SkyEmit::OutputShow::Fn");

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

		// Defaults are applied by the legacy request parser
		// (`TerminalResize/RequestFrom.rs`): cols 80, rows 24.
		expect(TerminalResize).toContain("|> Or(80)) as u32;");

		expect(TerminalResize).toContain('Numbered(Params, "rows", 24)');

		expect(TerminalResize).toContain('trim_start_matches("terminal:")');
	});

	it("channel mirrors agree on the output hide and decorations wires", () => {
		const OutputWire = "sky://output/hide";

		const Decorations = "sky://decorations/changed";

		expect(SkyChannels).toContain(`"Name": "${OutputWire}"`);

		expect(WindEvent).toContain(`OutputHide: "${OutputWire}"`);

		expect(CommonEvent).toMatch(/OutputHide\s+=>\s+"sky:\/\/output\/hide"/);

		expect(SkyChannels).toContain(`"Name": "${Decorations}"`);

		expect(WindEvent).toContain(`DecorationsChanged: "${Decorations}"`);

		expect(CommonEvent).toMatch(
			/DecorationsChanged\s+=>\s+"sky:\/\/decorations\/changed"/,
		);
	});
});
