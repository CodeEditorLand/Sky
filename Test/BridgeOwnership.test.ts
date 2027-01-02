/**
 * # Sky/Test/BridgeOwnership.test.ts: static one-owner and bridge-wiring gate.
 *
 * @module Test/BridgeOwnership
 *
 * ## Contract
 *
 * - `descriptor-driven bridge registry owns every sky:// channel`:
 *   the decomposed `InstallSkyBridge/` leaves derive fan-out channels from
 *   `SurfaceDescriptorBridge.UnclaimedSkyChannels()` (generated
 *   `SurfaceDescriptorRows`, no hand channel list), and derives DOM mirrors
 *   from `DescriptorDOMMirrorChannels()`; the direct tree-view/native handlers
 *   relay `cel:tree-view:refresh` and `cel:native:openExternal`.
 * - `Bridge registers one listener per channel`: `InstallSkyBridge/` carries the
 *   `RegisteredChannels` dedupe guard, reports duplicates, and marks
 *   descriptor ownership through `DescriptorBridge.MarkRegistered`.
 * - `Tree-view drag/drop is wired on the Sky side`: `InstallSkyBridge/` attaches
 *   `dragAndDropController`, reads `hasHandleDrag`/`hasHandleDrop`/mime types
 *   from the create payload and calls `tree.handleDrag`, `tree.handleDrop` and
 *   `tree.releaseDragOperation`.
 * - `Output channel creation is live when the registry is exposed`: `InstallSkyBridge/`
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

const BridgeRoot = path.join(
	SkyRoot,

	"Source",

	"Function",

	"Sky",

	"Bridge",
);

/** Concatenated source of the decomposed `InstallSkyBridge` leaves. */
const ReadSkyBridge = (Directory: string): string =>
	fs
		.readdirSync(Directory, { withFileTypes: true })
		.map((Entry) =>
			Entry.isDirectory()
				? ReadSkyBridge(path.join(Directory, Entry.name))
				: fs.readFileSync(path.join(Directory, Entry.name), "utf8"),
		)
		.join("\n");

const BridgeSource = ReadSkyBridge(
	path.join(
		SkyRoot,

		"Source",

		"Function",

		"Sky",

		"Bridge",

		"Function",

		"InstallSkyBridge",
	),
);

const ServicesSource = fs.readFileSync(
	path.join(SkyRoot, "Source", "Function", "Sky", "Bridge", "Services.d.ts"),

	"utf8",
);

const DescriptorBridgeSource = fs.readFileSync(
	path.join(
		SkyRoot,

		"Source",

		"Function",

		"Sky",

		"Bridge",

		"SurfaceDescriptorBridge.ts",
	),

	"utf8",
);

describe("Sky bridge channel ownership and wiring", () => {
	it("derives every sky:// channel and reply decision from generated SurfaceDescriptor rows", () => {
		expect(DescriptorBridgeSource).toContain("type SurfaceDescriptor");

		expect(DescriptorBridgeSource).toContain("SurfaceDescriptorRows");

		expect(DescriptorBridgeSource).toContain("SkyEventRows");

		expect(DescriptorBridgeSource).toContain("CreateDescriptorBridge");

		expect(DescriptorBridgeSource).toContain(
			"ResolveDescriptorReplyDisposition",
		);

		expect(DescriptorBridgeSource).toContain("UnclaimedSkyChannels");

		expect(BridgeSource).toContain("CreateDescriptorBridge");

		expect(BridgeSource).toContain("DescriptorDOMMirrorChannels");

		expect(BridgeSource).toContain("UnclaimedSkyChannels");

		expect(BridgeSource).toContain("DescriptorBridge.MarkRegistered");

		expect(BridgeSource).not.toMatch(/Channels:\s*\[\s*["']/);

		expect(BridgeSource).not.toContain("SkyEvent.ThemeChange");
	});

	it("derives remaining per-domain Sky channel tables from descriptor rows", () => {
		const ReadBridge = (Relative: string): string =>
			fs.readFileSync(path.join(BridgeRoot, Relative), "utf8");

		const DeadChannels = ReadBridge("InstallDeadChannelListeners.ts");

		expect(DeadChannels).toContain("DescriptorChannelsByPrefix");

		expect(DeadChannels).toContain(
			'DescriptorChannel("sky://debug/start")',
		);

		expect(DeadChannels).toContain("DescriptorDOMEvent");

		const SimpleRelays = ReadBridge("InstallSimpleRelays.ts");

		expect(SimpleRelays).toContain("DescriptorChannel");

		expect(SimpleRelays).not.toContain("SkyEvent.");

		const Diagnostics = ReadBridge("InstallDiagnostics.ts");

		expect(Diagnostics).toContain("DescriptorChannelsByPrefix");

		expect(Diagnostics).not.toContain("ChangedChannel");
	});

	it("Bridge registers one listener per channel", () => {
		expect(BridgeSource).toContain("RegisteredChannels");

		expect(BridgeSource).toContain("duplicate registration ignored");

		expect(BridgeSource).toContain("RegisteredChannels.delete(Channel)");

		expect(BridgeSource).toContain("DescriptorBridge.MarkRegistered");

		expect(BridgeSource).toContain("DOMMirrorChannels");

		expect(BridgeSource).toContain("cel:tree-view:refresh");

		expect(BridgeSource).toContain("cel:native:openExternal");
	});

	it("failed wiring retries on a bounded timer before replay", () => {
		expect(BridgeSource).toContain("ChannelRetries");

		expect(BridgeSource).toContain("InstallerRuns");

		expect(BridgeSource).toContain(
			'ResolveOperationClass("Bridge.WiringRetry")',
		);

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
