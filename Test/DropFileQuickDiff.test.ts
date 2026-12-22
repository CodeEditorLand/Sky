/**
 * # Sky/Test/DropFileQuickDiff.test.ts: static wiring gate for tree drop-file data and SCM quick diff.
 *
 * @module Test/DropFileQuickDiff
 *
 * ## Contract
 *
 * - `tree drop-file data is retained and answered`: `Bridge.ts` keeps
 *   `TreeViewDropFiles`, reads `File.data()`, registers
 *   `SkyEvent.TreeViewResolveDropFileData`, and answers `ResolveUIRequest`
 *   with `{ buffer: EncodeBase64(...) }`; Mountain's `TreeView.rs` forwards
 *   `(destinationViewId, requestId, dataItemId)` to
 *   `sky://tree-view/resolveDropFileData` through `SendUserInterfaceRequest`.
 * - `SCM quick diff is exposed and registered`: `CELExposeAccessor.ts` imports
 *   and exposes `IQuickDiffService` as `QuickDiff`/`QuickDiffService`, and
 *   `InstallSCM.ts` registers the shim provider with `addQuickDiffProvider`
 *   when `hasQuickDiffProvider` is set.
 * - `channel mirrors agree`: `SkyChannels.ts`, Wind's `SkyEvent.ts` and
 *   Common's `SkyEvent.rs` all carry `sky://tree-view/resolveDropFileData`.
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - Static source inspection only; it does not execute the bridge or the
 *   workbench.
 */

import fs from "node:fs";

import path from "node:path";

import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const Here = path.dirname(fileURLToPath(import.meta.url));

const LandRoot = path.resolve(Here, "../../..");

const Read = (Relative: string): string =>
	fs.readFileSync(path.join(LandRoot, Relative), "utf8");

const BridgeSource = Read("Element/Sky/Source/Function/Sky/Bridge.ts");

const TreeViewSource = Read(
	"Element/Mountain/Configuration/Source/Track/Effect/CreateEffectForRequest/TreeView.rs",
);

const ExposeSource = Read(
	"Element/Rest/Configuration/Source/Rewrite/Program/Payload/CELExposeAccessor.ts",
);

const SCMSource = Read(
	"Element/Sky/Source/Function/Sky/Bridge/InstallSCM.ts",
);

const SkyChannelsSource = Read(
	"Element/Sky/Source/Function/Generated/SkyChannels.ts",
);

const WindEventSource = Read("Element/Wind/Source/IPC/SkyEvent.ts");

const CommonEventSource = Read(
	"Element/Common/Configuration/Source/IPC/SkyEvent.rs",
);

const Wire = "sky://tree-view/resolveDropFileData";

describe("tree drop-file data and SCM quick diff wiring", () => {
	it("Sky retains drop files and answers resolveDropFileData", () => {
		expect(BridgeSource).toContain("TreeViewDropFiles");

		expect(BridgeSource).toContain("ResolveTreeViewDropFile");

		expect(BridgeSource).toContain("TreeViewResolveDropFileData");

		expect(BridgeSource).toContain("File.data");

		expect(BridgeSource).toContain("ResolveUIRequest");

		expect(BridgeSource).toContain("buffer: EncodeBase64");

		expect(BridgeSource).toContain("TreeViewDropFiles.delete");
	});

	it("Mountain forwards resolveDropFileData to Sky", () => {
		expect(TreeViewSource).toContain("TreeViewResolveDropFileData");

		expect(TreeViewSource).toContain("SendUserInterfaceRequest");

		expect(TreeViewSource).toContain("destinationViewId");

		expect(TreeViewSource).toContain("requestId");

		expect(TreeViewSource).toContain("dataItemId");

		expect(TreeViewSource).not.toContain("Mountain has no transfer cache");
	});

	it("channel mirrors agree on the new wire", () => {
		expect(SkyChannelsSource).toContain(`"Name": "${Wire}"`);

		expect(WindEventSource).toContain(
			`TreeViewResolveDropFileData: "${Wire}"`,
		);

		expect(CommonEventSource).toMatch(
			/TreeViewResolveDropFileData\s+=>\s+"sky:\/\/tree-view\/resolveDropFileData"/,
		);
	});

	it("Rest exposes IQuickDiffService and Sky registers the shim", () => {
		expect(ExposeSource).toContain("IQuickDiffService");

		expect(ExposeSource).toContain("../contrib/scm/common/quickDiff.js");

		expect(ExposeSource).toContain("QuickDiff:");

		expect(ExposeSource).toContain("QuickDiffService:");

		expect(SCMSource).toContain("addQuickDiffProvider");

		expect(SCMSource).toContain("hasQuickDiffProvider");

		expect(SCMSource).toContain("QuickDiffService");

		expect(SCMSource).toContain("QuickDiffDisposable");

		expect(SCMSource).toContain("Provider.getOriginalResource");

		expect(SCMSource).toContain("kind: \"primary\"");
	});
});
