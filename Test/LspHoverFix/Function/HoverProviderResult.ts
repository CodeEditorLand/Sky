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
import InstallLanguageFeatures from "../../../Source/Function/Sky/Bridge/InstallLanguageFeatures.js";
import { InstallFakeDOM, InstallFakeServices } from "../../FakeBridge.js";
import AttachFakeExtHost from "./AttachFakeExtHost.js";
import BuildServices from "./BuildServices.js";
import CreateHoverInvoke from "./CreateHoverInvoke.js";
import DocumentDeltaFrame from "./DocumentDeltaFrame.js";
import FileURI from "./FileURI.js";
import TaggedFileURI from "./TaggedFileURI.js";

/** Assert hover returns the provider result when the document delta arrives before the provider request. */
export default async (): Promise<void> => {
	InstallFakeDOM();

	const { Registries, Services } = BuildServices();

	InstallFakeServices(Services);

	const Frames = AttachFakeExtHost();

	let ProviderCalls = 0;

	const Invoke = CreateHoverInvoke(async () => {
		ProviderCalls++;

		return { contents: [{ value: "hover result for test.ts" }] };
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

	// Start hover BEFORE the document delta is delivered. Sky forwards the
	// request immediately; the real Cocoon route gates the ext-host provider on
	// DocumentRelayReadiness.
	const HoverTask = Hover.provideHover(
		{ uri: { toString: () => "file:///test.ts" } },

		{ column: 10, lineNumber: 5 },

		Token,

		{ includeDeclaration: true },
	);

	expect(Invoke).toHaveBeenCalledWith(
		"MountainIPCInvoke",

		expect.objectContaining({ method: "language:provideHover" }),
	);

	// The route must not invoke the ext-host provider before the document
	// delta is delivered to the attached sink.
	expect(ProviderCalls).toBe(0);

	// Simulate Wind's ordered forward and Mountain's relay to Cocoon for the
	// renderer document delta frame. The fake Invoke boundary runs Cocoon's
	// real DecodeExtensionHostMessage + SendToExtHost owners.
	const DeltaFrame = DocumentDeltaFrame([FileURI("/test.ts")]);

	expect(
		await Invoke("MountainIPCInvoke", {
			Origin: "wind",

			method: "cocoon:extensionHostMessage",

			params: [
				{
					data: Array.from(DeltaFrame),

					responseChannel: "lsp-hover-fix",
				},
			],
		}),
	).toEqual({ success: true });

	const Key = KeyOfRelayedDocument(TaggedFileURI("file:///test.ts"))!;

	// Attached but still handshaking: the delta is queued, not delivered.
	expect(await WaitForRelayedDocument(Key, 10)).toBe("Unknown");

	expect(Frames).toEqual([]);

	MarkExtHostReady();

	expect(await WaitForRelayedDocument(Key, 30)).toBe("Delivered");

	expect(Frames).toHaveLength(1);

	const Result = await HoverTask;

	// Hover returns the provider result (NOT null) once the delta was flushed.
	expect(Result).toEqual({
		contents: [{ value: "hover result for test.ts" }],
	});

	expect(ProviderCalls).toBe(1);

	// MountainIPCInvoke carried the Sky wire payload with zero-based position.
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
