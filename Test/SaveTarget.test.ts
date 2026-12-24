/**
 * # Sky/Test/SaveTarget.test.ts: behavior tests for `workspace.save(uri)`/`saveAs(uri)` targeting.
 *
 * @module Test/SaveTarget
 *
 * ## Contract
 *
 * - `InstallEditorAndOutput` extracts the requested URI from a string,
 *   `{ uri }`/`{ external }`, URIComponents object or URI instance, hydrates it
 *   through the workbench `URI`, calls `ITextFileService.save(resource,
 *   { force: true })` / `saveAs(resource)`, and resolves the round-trip with
 *   the returned URI text.
 * - The active-editor `workbench.action.files.save` / `saveAs` command runs
 *   only when the payload carries no URI.
 * - Rest exposes `ITextFileService` under `TextFileService`/`textFileService`
 *   (keeping `TextFile`), `Services.d.ts` declares the text-file service
 *   keys, Sky matches the compiled `ITextFileService` shape, and Mountain
 *   routes `$save(uri, { saveAs })` to `sky://workspace/saveAs` (cross-package
 *   source contract checks; Rest, the compiled editor and Mountain are not
 *   executed from Sky's test runner).
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - The fake `ITextFileService` returns fixed URIs; the real save dialog and
 *   file-system writes are not executed.
 */

import fs from "node:fs";

import path from "node:path";

import { fileURLToPath } from "node:url";

import { describe, expect, it, vi } from "vitest";

import InstallEditorAndOutput from "../Source/Function/Sky/Bridge/InstallEditorAndOutput.js";

import {
	CreateFakeBridge,
	CreateFakeURI,
	InstallFakeDom,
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

const ExposeSource = Read(
	"Element/Rest/Configuration/Source/Rewrite/Program/Payload/CELExposeAccessor.ts",
);

const ServicesSource = Read(
	"Element/Sky/Source/Function/Sky/Bridge/Services.d.ts",
);

const WorkspaceSource = ReadTree(
	"Element/Mountain/Configuration/Source/Track/Effect/CreateEffectForRequest/Workspace",
);

const TextFilesSource = Read(
	"Dependency/Microsoft/Dependency/Editor/src/vs/workbench/services/textfile/common/textfiles.ts",
);

/** Build the fake workbench, service bag and installer dependencies. */
const BuildInstall = async () => {
	InstallFakeDom();

	const SavedURI = CreateFakeURI().parse("file:///saved.ts");

	const TargetURI = CreateFakeURI().parse("file:///target.ts");

	const TextFileService = {
		save: vi.fn(async () => SavedURI),

		saveAs: vi.fn(async () => TargetURI),
	};

	const Services: Record<string, unknown> = {
		TextFileService,

		URI: CreateFakeURI(),
	};

	InstallFakeServices(Services);

	const Workbench = {
		commands: { executeCommand: vi.fn(async () => true) },

		env: { openUri: vi.fn(async () => true) },
	};

	const Bridge = CreateFakeBridge();

	const ResolveUIRequest = vi.fn();

	const OutputChannels = new Map<string, string[]>();

	await InstallEditorAndOutput({
		BuildOpenArg: (Source: unknown) => Source,

		GetOrCreateChannel: (ID: string) => {
			if (!OutputChannels.has(ID)) OutputChannels.set(ID, []);

			return OutputChannels.get(ID)!;
		},

		GetWorkbench: () => Workbench as any,

		Invoke: vi.fn(async () => undefined),

		OutputChannels,

		Register: Bridge.Register,

		ResolveUIRequest,
	});

	return {
		Bridge,

		OutputChannels,

		ResolveUIRequest,

		TextFileService,

		Workbench,
	};
};

describe("workspace save/saveAs behavior", () => {
	it("saves a requested URI through ITextFileService.save with force", async () => {
		const { Bridge, ResolveUIRequest, TextFileService } =
			await BuildInstall();

		await Bridge.Emit("sky://workspace/save", {
			Payload: { path: "/a.ts", scheme: "file" },

			RequestIdentifier: "save-1",
		});

		expect(TextFileService.save).toHaveBeenCalledTimes(1);

		const [Resource, Options] = TextFileService.save.mock.calls[0]!;

		expect(Resource.path).toBe("/a.ts");

		expect(Options).toEqual({ force: true });

		expect(ResolveUIRequest).toHaveBeenCalledWith(
			"save-1",

			"file:///saved.ts",
		);
	});

	it("extracts the URI from a { uri } wrapper and a bare string", async () => {
		const { Bridge, ResolveUIRequest, TextFileService } =
			await BuildInstall();

		await Bridge.Emit("sky://workspace/save", {
			Payload: { uri: { path: "/wrapped.ts", scheme: "file" } },

			RequestIdentifier: "save-wrapped",
		});

		expect(TextFileService.save.mock.calls[0]![0].path).toBe("/wrapped.ts");

		await Bridge.Emit("sky://workspace/save", {
			Payload: "file:///string.ts",

			RequestIdentifier: "save-string",
		});

		expect(TextFileService.save.mock.calls[1]![0].path).toBe("/string.ts");

		expect(ResolveUIRequest).toHaveBeenCalledWith(
			"save-wrapped",

			"file:///saved.ts",
		);

		expect(ResolveUIRequest).toHaveBeenCalledWith(
			"save-string",

			"file:///saved.ts",
		);
	});

	it("saveAs targets ITextFileService.saveAs and resolves the returned target", async () => {
		const { Bridge, ResolveUIRequest, TextFileService } =
			await BuildInstall();

		await Bridge.Emit("sky://workspace/saveAs", {
			Payload: { path: "/a.ts", scheme: "file" },

			RequestIdentifier: "saveas-1",
		});

		expect(TextFileService.saveAs).toHaveBeenCalledTimes(1);

		expect(TextFileService.saveAs.mock.calls[0]![0].path).toBe("/a.ts");

		expect(ResolveUIRequest).toHaveBeenCalledWith(
			"saveas-1",

			"file:///target.ts",
		);
	});

	it("falls back to the active-editor command only when no URI is requested", async () => {
		const { Bridge, ResolveUIRequest, TextFileService, Workbench } =
			await BuildInstall();

		await Bridge.Emit("sky://workspace/save", {
			Payload: null,

			RequestIdentifier: "save-active",
		});

		expect(TextFileService.save).not.toHaveBeenCalled();

		expect(Workbench.commands.executeCommand).toHaveBeenCalledWith(
			"workbench.action.files.save",
		);

		expect(ResolveUIRequest).toHaveBeenCalledWith("save-active", null);

		Workbench.commands.executeCommand.mockClear();

		await Bridge.Emit("sky://workspace/saveAs", {
			Payload: null,

			RequestIdentifier: "saveas-active",
		});

		expect(TextFileService.saveAs).not.toHaveBeenCalled();

		expect(Workbench.commands.executeCommand).toHaveBeenCalledWith(
			"workbench.action.files.saveAs",
		);

		expect(ResolveUIRequest).toHaveBeenCalledWith("saveas-active", null);
	});
});

describe("save target contracts in other packages", () => {
	it("Rest exposes ITextFileService under TextFileService/textFileService and keeps TextFile", () => {
		expect(ExposeSource).toContain(
			"TextFile: Resolve(InstantiationService, ITextFileService)",
		);

		expect(ExposeSource).toContain(
			"TextFileService: Resolve(InstantiationService, ITextFileService)",
		);

		expect(ExposeSource).toContain(
			"textFileService: Resolve(InstantiationService, ITextFileService)",
		);
	});

	it("Sky service bag declares the text file service keys", () => {
		expect(ServicesSource).toContain(
			"TextFileService?: CelTextFileServiceLike;",
		);

		expect(ServicesSource).toContain(
			"textFileService?: CelTextFileServiceLike;",
		);

		expect(ServicesSource).toContain("interface CelTextFileServiceLike");

		expect(ServicesSource).toContain("saveAs?: (");
	});

	it("Sky matches the compiled ITextFileService save/saveAs shape", () => {
		expect(TextFilesSource).toContain(
			"save(resource: URI, options?: ITextFileSaveOptions): Promise<URI | undefined>;",
		);

		expect(TextFilesSource).toContain(
			"saveAs(resource: URI, targetResource?: URI, options?: ITextFileSaveAsOptions): Promise<URI | undefined>;",
		);
	});

	it("Mountain routes the $save saveAs flag to sky://workspace/saveAs", () => {
		expect(WorkspaceSource).toContain('.get("saveAs")');

		expect(WorkspaceSource).toContain('"sky://workspace/saveAs"');

		expect(WorkspaceSource).toContain(
			"crate::VSCode::base::common::uri::URI::revive::Fn",
		);

		expect(WorkspaceSource).toContain(
			"let SavedURI = if SaveResult.is_null()",
		);
	});
});
