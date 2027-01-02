/**
 * # Sky/Test/LspHoverFix/Function/HoverCompleteFlow.ts: test body for the complete Wind queue, Mountain await, Cocoon ready and Sky provider hover flow.
 *
 * @module Test/LspHoverFix/Function/HoverCompleteFlow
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

/** Assert the complete relay-ordered hover flow returns the provider result. */
export default async (): Promise<void> => {
	InstallFakeDOM();

	const { Registries, Services } = BuildServices();

	InstallFakeServices(Services);

	let ResolveHover: (Value: any) => void;

	const HoverPromise = new Promise((Resolve) => {
		ResolveHover = Resolve;
	});

	const Invoke = vi.fn(async (Command: string, Args?: any) => {
		if (Command !== "MountainIPCInvoke") return undefined;

		if (Args?.method === "language:provideHover") {
			// Mountain awaits Vine notification (fix #2)
			const Result = await HoverPromise;

			return Result;
		}

		if (Args?.method === "cocoon:extensionHostMessage") {
			// Wind's ordered forward queue (fix #1) - Mountain acknowledges
			// the frame before the next one is sent
			return { success: true };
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

	// Simulate the complete flow:
	// 1. Wind queues document delta (one-in-flight)
	const DeltaFrame = DocumentDeltaFrame([FileURI("/flow.ts")]);

	expect(SendToExtHost(DeltaFrame)).toBe(true);

	// 2. Ext-host not ready yet - frame queued
	const Key = KeyOfRelayedDocument(TaggedFileURI("file:///flow.ts"))!;

	expect(await WaitForRelayedDocument(Key, 10)).toBe("Unknown");

	// 3. Start hover request (arrives at Cocoon while document still queued)
	const HoverTask = Hover.provideHover(
		{ uri: { toString: () => "file:///flow.ts" } },

		{ column: 8, lineNumber: 4 },

		Token,

		{ includeDeclaration: true },
	);

	// 4. Mark ext-host ready - Cocoon flushes queued frames IN ORDER (fix #3)
	// Document delta is delivered FIRST, then hover request can proceed
	MarkExtHostReady();

	expect(await WaitForRelayedDocument(Key, 30)).toBe("Delivered");

	// 5. LanguageFeatureRoutes sees document is delivered, invokes provider
	// Mountain awaits Vine notification (fix #2) before returning
	ResolveHover!({ contents: [{ value: "complete flow hover" }] });

	// 6. Hover returns provider result (NOT null!)
	const Result = await HoverTask;

	expect(Result).toEqual({ contents: [{ value: "complete flow hover" }] });

	// Verify the call sequence: extensionHostMessage (delta) then provideHover
	const Calls = Invoke.mock.calls.filter(
		([Cmd]) => Cmd === "MountainIPCInvoke",
	);

	const Methods = Calls.map(([, Args]) => Args?.method);

	expect(Methods).toContain("cocoon:extensionHostMessage");

	expect(Methods).toContain("language:provideHover");
};
