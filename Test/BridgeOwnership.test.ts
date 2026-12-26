/**
 * # Sky/Test/BridgeOwnership.test.ts: static one-owner and bridge-wiring gate.
 *
 * @module Test/BridgeOwnership
 *
 * ## Contract
 *
 * - `FanOut owns only channels without a dedicated installer`: the `Channels`
 *   list in `InstallSkyBridge.ts` excludes `DiagnosticsChanged`, `TreeViewCreate`,
 *   `TreeViewRefresh`, `NativeOpenExternal`, `EditorApplyEdits`,
 *   `EditorOpenDocument`, `EditorSaveAll`, `OutputReplace`,
 *   `StatusBarCreate`, `StatusBarDispose`, `StatusBarDisposeEntry`,
 *   `StatusBarSetEntry`, `WebviewSetHTML` and `SCMCommand`, and keeps
 *   `ThemeChange`, `TreeViewDispose`, `TestRegistered`, `SCMProviderAdded`,
 *   `SCMProviderRemoved`, `DocumentsOpen`, `DocumentsSaved` and
 *   `OutputReveal`.
 * - `Bridge registers one listener per channel`: `InstallSkyBridge.ts` carries the
 *   `RegisteredChannels` dedupe guard and reports duplicates; the DOM mirrors
 *   of pruned fan-out channels live in `DOMMirrorChannels` and the direct
 *   tree-view/native handlers relay `cel:tree-view:refresh` and
 *   `cel:native:openExternal`.
 * - `Tree-view drag/drop is wired on the Sky side`: `InstallSkyBridge.ts` attaches
 *   `dragAndDropController`, reads `hasHandleDrag`/`hasHandleDrop`/mime types
 *   from the create payload and calls `tree.handleDrag`, `tree.handleDrop` and
 *   `tree.releaseDragOperation`.
 * - `Output channel creation is live when the registry is exposed`: `InstallSkyBridge.ts`
 *   calls `OutputChannelRegistry.registerChannel` through `EnsureOutputChannel`.
 * - `Services.d.ts declares the workbench service bag`: the output registry,
 *   decorations, views, quick input, progress, editor, command, test
 *   (`TestService`/`Tests`, `TestProfileService`/`TestProfiles`,
 *   `TestResultService`/`TestResults`) and SCM services are declared.
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - Static source inspection only; does not load the bridge or the workbench.
 */

import fs from "node:fs";

import path from "node:path";

import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const Here = path.dirname(fileURLToPath(import.meta.url));

const SkyRoot = path.resolve(Here, "..");

const BridgeSource = fs.readFileSync(
	path.join(
		SkyRoot,

		"Source",

		"Function",

		"Sky",

		"Bridge",

		"Function",

		"InstallSkyBridge.ts",
	),

	"utf8",
);

const ServicesSource = fs.readFileSync(
	path.join(SkyRoot, "Source", "Function", "Sky", "Bridge", "Services.d.ts"),

	"utf8",
);

/** Extract the `Channels: [ ... ]` block from the InstallFanOut thunk. */
const FanOutChannels = (): string[] => {
	const Start = BridgeSource.indexOf('RunInstaller("InstallFanOut"');

	expect(Start).toBeGreaterThanOrEqual(0);

	const ChannelsStart = BridgeSource.indexOf("Channels: [", Start);

	expect(ChannelsStart).toBeGreaterThanOrEqual(0);

	const ChannelsEnd = BridgeSource.indexOf("]", ChannelsStart);

	expect(ChannelsEnd).toBeGreaterThan(ChannelsStart);

	return Array.from(
		BridgeSource.slice(ChannelsStart, ChannelsEnd).matchAll(
			/SkyEvent\.([A-Za-z0-9_]+)/g,
		),
	).map((Match) => Match[1]!);
};

describe("Sky bridge channel ownership and wiring", () => {
	it("FanOut owns only channels without a dedicated installer", () => {
		const Channels = FanOutChannels();

		for (const Pruned of [
			"DiagnosticsChanged",

			"TreeViewCreate",

			"TreeViewRefresh",

			"NativeOpenExternal",

			"EditorApplyEdits",

			"EditorOpenDocument",

			"EditorSaveAll",

			"OutputReplace",

			"StatusBarCreate",

			"StatusBarDispose",

			"StatusBarDisposeEntry",

			"StatusBarSetEntry",

			"WebviewSetHTML",

			"SCMCommand",
		]) {
			expect(Channels, Pruned).not.toContain(Pruned);
		}

		for (const Kept of [
			"ThemeChange",

			"TreeViewDispose",

			"TestRegistered",

			"SCMProviderAdded",

			"SCMProviderRemoved",

			"DocumentsOpen",

			"DocumentsSaved",

			"OutputReveal",
		]) {
			expect(Channels, Kept).toContain(Kept);
		}
	});

	it("Bridge registers one listener per channel", () => {
		expect(BridgeSource).toContain("RegisteredChannels");

		expect(BridgeSource).toContain("duplicate registration ignored");

		expect(BridgeSource).toContain("RegisteredChannels.delete(Channel)");

		expect(BridgeSource).toContain("DOMMirrorChannels");

		expect(BridgeSource).toContain("cel:tree-view:refresh");

		expect(BridgeSource).toContain("cel:native:openExternal");
	});

	it("failed wiring retries on a bounded timer before replay", () => {
		expect(BridgeSource).toContain("ChannelRetries");

		expect(BridgeSource).toContain("InstallerRuns");

		expect(BridgeSource).toContain("WIRING_RETRY_DELAY_MS = 250");

		expect(BridgeSource).toContain("MAX_WIRING_RETRIES = 40");

		expect(BridgeSource).toContain("RetryFailedWiring");

		expect(BridgeSource).toContain("ScheduleWiringRetry");

		expect(BridgeSource).toContain("replay deferred: incomplete bridge");
	});

	it("tree-view drag/drop is wired on the Sky side", () => {
		expect(BridgeSource).toContain("dragAndDropController");

		expect(BridgeSource).toContain("hasHandleDrag");

		expect(BridgeSource).toContain("hasHandleDrop");

		expect(BridgeSource).toContain("dropMimeTypes");

		expect(BridgeSource).toContain("dragMimeTypes");

		expect(BridgeSource).toContain("tree.handleDrag");

		expect(BridgeSource).toContain("tree.handleDrop");

		expect(BridgeSource).toContain("tree.releaseDragOperation");

		expect(BridgeSource).toContain("InstallTreeViewDOM");
	});

	it("output channel creation is live when the registry is exposed", () => {
		expect(BridgeSource).toContain("OutputChannelRegistry");

		expect(BridgeSource).toContain("EnsureOutputChannel");

		expect(BridgeSource).toContain("registerChannel");

		expect(BridgeSource).toContain("GetOrCreateChannel =");
	});

	it("Services.d.ts declares the workbench service bag", () => {
		for (const Service of [
			"OutputChannelRegistry",

			"OutputService",

			"Decorations",

			"Views",

			"ViewsService",

			"QuickInput",

			"QuickInputService",

			"Progress",

			"ProgressService",

			"Editor",

			"EditorService",

			"Commands",

			"CommandService",

			"TestService",

			"Tests",

			"TestProfileService",

			"TestProfiles",

			"TestResultService",

			"TestResults",

			"SCM",

			"SCMService",

			"QuickDiff",

			"QuickDiffService",
		]) {
			expect(ServicesSource, Service).toContain(`${Service}?:`);
		}
	});
});
