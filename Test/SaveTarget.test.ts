/**
 * # Sky/Test/SaveTarget.test.ts: static wiring gate for `workspace.save(uri)`/`saveAs(uri)` targeting.
 *
 * @module Test/SaveTarget
 *
 * ## Contract
 *
 * - `Rest exposes ITextFileService under TextFileService/textFileService`:
 *   `CELExposeAccessor.ts` resolves `ITextFileService` for `TextFile`,
 *   `TextFileService` and `textFileService` (the short alias is kept).
 * - `Sky save/saveAs resolve the payload URI and target ITextFileService`:
 *   `InstallEditorAndOutput.ts` extracts a URI from a string, a URIComponents
 *   object, `{ uri }`/`{ external }` or a URI instance, hydrates it with the
 *   workbench `URI`, and calls `save(Resource, { force: true })` or
 *   `saveAs(Resource)`; the active-editor command only runs when the payload
 *   carries no URI.
 * - `Mountain routes the $save saveAs flag to sky://workspace/saveAs`:
 *   `Workspace.rs` reads `saveAs` from `$save(uri, { saveAs })` and
 *   normalizes the Sky answer to URIComponents for `URI.revive`.
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - Static source inspection only; it does not execute the bridge, the
 *   workbench or Mountain.
 */

import fs from "node:fs";

import path from "node:path";

import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const Here = path.dirname(fileURLToPath(import.meta.url));

const LandRoot = path.resolve(Here, "../../..");

const Read = (Relative: string): string =>
	fs.readFileSync(path.join(LandRoot, Relative), "utf8");

const ExposeSource = Read(
	"Element/Rest/Configuration/Source/Rewrite/Program/Payload/CELExposeAccessor.ts",
);

const BridgeSource = Read(
	"Element/Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput.ts",
);

const ServicesSource = Read(
	"Element/Sky/Source/Function/Sky/Bridge/Services.d.ts",
);

const WorkspaceSource = Read(
	"Element/Mountain/Configuration/Source/Track/Effect/CreateEffectForRequest/Workspace.rs",
);

const TextFilesSource = Read(
	"Dependency/Microsoft/Dependency/Editor/src/vs/workbench/services/textfile/common/textfiles.ts",
);

describe("workspace save/saveAs target wiring", () => {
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

	it("Sky resolves the payload URI and targets ITextFileService.save/saveAs", () => {
		expect(BridgeSource).toContain("ExtractSaveURIArg");

		expect(BridgeSource).toContain("ResolveSaveResource");

		expect(BridgeSource).toContain("Services?.TextFileService ??");

		expect(BridgeSource).toContain("Services?.TextFile;");

		expect(BridgeSource).toContain(
			'typeof TextFileService.save === "function"',
		);

		expect(BridgeSource).toContain("TextFileService.save(Resource, {");

		expect(BridgeSource).toContain("TextFileService.saveAs(Resource)");

		expect(BridgeSource).not.toContain("toString: () => URIArg");

		expect(BridgeSource).toContain("else if (!URIArg)");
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
