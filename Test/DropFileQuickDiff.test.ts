/**
 * # Sky/Test/DropFileQuickDiff.test.ts: tree drop-file data and SCM quick-diff contracts.
 *
 * @module Test/DropFileQuickDiff
 *
 * ## Contract
 *
 * - `InstallSCM` registers a contributed quick-diff provider on
 *   `sky://scm/command` `registerQuickDiffProvider` with
 *   `IQuickDiffService.addQuickDiffProvider` (`kind: "contributed"`,
 *   `id`, `label`, `rootUri`, `selector`); its `getOriginalResource`
 *   forwards `cocoon:request` `quickDiff.provideOriginalResource` and
 *   revives the returned URI; `unregisterQuickDiffProvider` disposes it.
 * - `Bridge/Function/InstallSkyBridge.ts` retains `tree.handleDrop` files in `TreeViewDropFiles`,
 *   reads `File.data()`, registers `SkyEvent.TreeViewResolveDropFileData`,
 *   answers `ResolveUIRequest` with `{ buffer: EncodeBase64(...) }` and
 *   clears the entry when the drop settles; Mountain's `TreeView.rs`
 *   forwards `(destinationViewId, requestId, dataItemId)` to
 *   `sky://tree-view/resolveDropFileData` through `SendUserInterfaceRequest`
 *   (InstallSkyBridge.ts is the bridge bootstrap and Mountain is Rust: these stay
 *   cross-package source contract checks).
 * - The channel mirrors (`SkyChannels.ts`, Wind's `SkyEvent.ts`, Common's
 *   `SkyEvent.rs`) agree on `sky://tree-view/resolveDropFileData`.
 * - Rest exposes `IQuickDiffService` as `QuickDiff`/`QuickDiffService`.
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - Drop-file retention lives inside the `InstallSkyBridge.ts` install pass, which
 *   loads every sub-installer and Tauri listener; this test pins its source
 *   contract instead of booting the whole bridge. The SCM quick-diff half is
 *   exercised behaviorally through `InstallSCM`.
 */

import fs from "node:fs";

import path from "node:path";

import { fileURLToPath } from "node:url";

import { describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({
	invoke: (Command: string, Args?: unknown) =>
		(globalThis as any).window.__TAURI_INTERNALS__.invoke(Command, Args),
}));

import InstallSCM from "../Source/Function/Sky/Bridge/InstallSCM.js";

import {
	CreateFakeBridge,
	CreateFakeURI,
	FakeEmitter,
	InstallFakeDOM,
	InstallFakeServices,
	InstallFakeTauri,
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

const BridgeSource = Read(
	"Element/Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge.ts",
);

const TreeViewSource = ReadTree(
	"Element/Mountain/Configuration/Source/Track/Effect/CreateEffectForRequest/TreeView",
);

const ExposeSource = Read(
	"Element/Rest/Configuration/Source/Rewrite/Program/Payload/CELExposeAccessor.ts",
);

const SkyChannelsSource = Read(
	"Element/Sky/Source/Function/Generated/SkyChannels.ts",
);

const WindEventSource = Read("Element/Wind/Source/IPC/SkyEvent.ts");

const CommonEventSource = Read(
	"Element/Common/Configuration/Source/Workbench/IPC/SkyEvent.rs",
);

const Wire = "sky://tree-view/resolveDropFileData";

describe("tree drop-file data contract", () => {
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

	it("channel mirrors agree on the wire", () => {
		expect(SkyChannelsSource).toContain(`"Name": "${Wire}"`);

		expect(WindEventSource).toContain(
			`TreeViewResolveDropFileData: "${Wire}"`,
		);

		expect(CommonEventSource).toMatch(
			/TreeViewResolveDropFileData\s+=>\s+"sky:\/\/tree-view\/resolveDropFileData"/,
		);
	});
});

describe("SCM contributed quick diff behavior", () => {
	it("registers a contributed provider, forwards getOriginalResource and disposes on unregister", async () => {
		InstallFakeDOM();

		const { Calls } = InstallFakeTauri((Command, Args) => {
			if (
				Command === "MountainIPCInvoke" &&
				Args?.method === "cocoon:request" &&
				Args.params?.[0] === "quickDiff.provideOriginalResource"
			) {
				return { path: "/original.ts", scheme: "file" };
			}

			return undefined;
		});

		const Disposable = { dispose: vi.fn() };

		const QuickDiff = {
			addQuickDiffProvider: vi.fn(() => Disposable),
		};

		InstallFakeServices({
			Emitter: FakeEmitter,

			QuickDiff,

			SCM: { registerSCMProvider: vi.fn() },

			URI: CreateFakeURI(),
		} satisfies Record<string, unknown>);

		const Bridge = CreateFakeBridge();

		await InstallSCM({ Register: Bridge.Register });

		await Bridge.Emit("sky://scm/command", {
			Payload: {
				handle: 21,

				id: "contributed-qd",

				label: "Contributed Quick Diff",

				op: "registerQuickDiffProvider",

				rootUri: { path: "/workspace", scheme: "file" },

				selector: { language: "typescript" },
			},

			RequestIdentifier: "req-qd",
		});

		expect(QuickDiff.addQuickDiffProvider).toHaveBeenCalledTimes(1);

		const Registration = QuickDiff.addQuickDiffProvider.mock.calls[0]![0];

		expect(Registration).toMatchObject({
			id: "contributed-qd",

			kind: "contributed",

			label: "Contributed Quick Diff",

			selector: { language: "typescript" },
		});

		expect(Registration.rootUri.path).toBe("/workspace");

		expect(
			(
				await Registration.getOriginalResource({
					path: "/a.ts",

					scheme: "file",
				})
			).path,
		).toBe("/original.ts");

		expect(
			Calls.some(
				(Call) =>
					Call.Command === "MountainIPCInvoke" &&
					Call.Args?.method === "cocoon:request" &&
					Call.Args.params?.[0] ===
						"quickDiff.provideOriginalResource" &&
					Call.Args.params?.[1]?.handle === 21,
			),
		).toBe(true);

		await Bridge.Emit("sky://scm/command", {
			Payload: { handle: 21, op: "unregisterQuickDiffProvider" },
		});

		expect(Disposable.dispose).toHaveBeenCalledTimes(1);
	});

	it("Rest exposes IQuickDiffService as QuickDiff and QuickDiffService", () => {
		expect(ExposeSource).toContain("IQuickDiffService");

		expect(ExposeSource).toContain("../contrib/scm/common/quickDiff.js");

		expect(ExposeSource).toContain("QuickDiff:");

		expect(ExposeSource).toContain("QuickDiffService:");
	});
});
