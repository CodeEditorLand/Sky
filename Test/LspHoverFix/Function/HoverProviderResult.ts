/**
 * # Sky/Test/LspHoverFix/Function/HoverProviderResult.ts: test body for hover returning the provider result when the document delta arrives first.
 *
 * @module Test/LspHoverFix/Function/HoverProviderResult
 */

import { expect, vi } from "vitest";

import {
	KeyOfRelayedDocument,
	WaitForRelayedDocument,
} from "../../../../Cocoon/Source/Protocol/Server/Function/ExtHost/DocumentRelayReadiness.js";
import MarkExtHostReady from "../../../../Cocoon/Source/Protocol/Server/Function/ExtHost/MarkExtHostReady.js";
import SendToExtHost from "../../../../Cocoon/Source/Protocol/Server/Function/ExtHost/SendToExtHost.js";
import InstallLanguageFeatures from "../../../Source/Function/Sky/Bridge/InstallLanguageFeatures.js";
import { InstallFakeDOM, InstallFakeServices } from "../../FakeBridge.js";
import BuildServices from "./BuildServices.js";
import DocumentDeltaFrame from "./DocumentDeltaFrame.js";
import FileURI from "./FileURI.js";
import TaggedFileURI from "./TaggedFileURI.js";

/** Assert hover returns the provider result when the document delta arrives before the provider request. */
export default async (): Promise<void> => {
	InstallFakeDOM();

	const { Registries, Services } = BuildServices();

	InstallFakeServices(Services);

	let HoverResolve: (Value: any) => void;

	const HoverPromise = new Promise((Resolve) => {
		HoverResolve = Resolve;
	});

	const Invoke = vi.fn(async (Command: string, Args?: any) => {
		if (Command !== "MountainIPCInvoke") return undefined;

		if (Args?.method === "language:provideHover") {
			// Simulate Mountain awaiting Vine notification (fix #2)
			// The notification is awaited before returning
			const Result = await HoverPromise;

			return Result;
		}

		return undefined;
	});

	await InstallLanguageFeatures({
		GetServices: () => Services,
		Invoke,
	});

	const Hover = Registries["hoverProvider"]!.register.mock.calls[0]![1];

	const Token = {
		isCancellationRequested: false,

		onCancellationRequested: vi.fn(() => ({ dispose: vi.fn() })),
	};

	// Start hover request BEFORE document delta is delivered
	// This simulates the race condition that caused the original failure
	const HoverTask = Hover.provideHover(
		{ uri: { toString: () => "file:///test.ts" } },

		{ column: 10, lineNumber: 5 },

		Token,

		{ includeDeclaration: true },
	);

	// At this point, the hover request is waiting in Cocoon's LanguageFeatureRoutes
	// because the document hasn't been delivered yet (fix #3: WaitForRelayedDocument)

	// Verify the provider hasn't been called yet (document not ready)
	expect(Invoke).not.toHaveBeenCalledWith(
		"MountainIPCInvoke",
		expect.objectContaining({ method: "language:provideHover" }),
	);

	// Now deliver the document delta through Cocoon's queue (fix #1: ordered forward queue in Wind)
	// This simulates Wind forwarding the $acceptDocumentsAndEditorsDelta frame
	const DeltaFrame = DocumentDeltaFrame([FileURI("/test.ts")]);

	// Queue the frame (simulates Wind's one-in-flight forward queue)
	expect(SendToExtHost(DeltaFrame)).toBe(true);

	// Frame is queued because ext-host not ready yet
	const Key = KeyOfRelayedDocument(TaggedFileURI("file:///test.ts"))!;

	expect(await WaitForRelayedDocument(Key, 10)).toBe("Unknown");

	// Mark ext-host ready (fix #3: flushes queued frames in order)
	MarkExtHostReady();

	// Frame is now delivered
	expect(await WaitForRelayedDocument(Key, 30)).toBe("Delivered");

	// Now resolve the hover - provider should be called and return result
	HoverResolve!({ contents: [{ value: "hover result for test.ts" }] });

	const Result = await HoverTask;

	// Verify hover returns the provider result (NOT null!)
	expect(Result).toEqual({
		contents: [{ value: "hover result for test.ts" }],
	});

	// Verify MountainIPCInvoke was called with correct parameters
	const Calls = Invoke.mock.calls.filter(
		([Cmd, Args]) =>
			Cmd === "MountainIPCInvoke" &&
			Args?.method === "language:provideHover",
	);

	expect(Calls).toHaveLength(1);

	expect(Calls[0][1].params[0]).toEqual(
		expect.objectContaining({
			context: { includeDeclaration: true },
			position: { character: 9, line: 4 }, // zero-based
			requestId: expect.any(String),
			uri: "file:///test.ts",
		}),
	);
};
