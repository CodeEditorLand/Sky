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
import InstallLanguageFeatures from "../../../Source/Function/Sky/Bridge/InstallLanguageFeatures.js";
import { InstallFakeDOM, InstallFakeServices } from "../../FakeBridge.js";
import AttachFakeExtHost from "./AttachFakeExtHost.js";
import BuildServices from "./BuildServices.js";
import CreateHoverInvoke from "./CreateHoverInvoke.js";
import DocumentDeltaFrame from "./DocumentDeltaFrame.js";
import FileURI from "./FileURI.js";
import TaggedFileURI from "./TaggedFileURI.js";

/** Assert the complete relay-ordered hover flow returns the provider result. */
export default async (): Promise<void> => {
	InstallFakeDOM();

	const { Registries, Services } = BuildServices();

	InstallFakeServices(Services);

	const Frames = AttachFakeExtHost();

	let ProviderCalls = 0;

	const Invoke = CreateHoverInvoke(async () => {
		ProviderCalls++;

		return { contents: [{ value: "complete flow hover" }] };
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
	// 1. Wind forwards the document delta (one-in-flight) through Mountain; the
	//    fake Invoke boundary runs Cocoon's DecodeExtensionHostMessage +
	//    SendToExtHost owners.
	const DeltaFrame = DocumentDeltaFrame([FileURI("/flow.ts")]);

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

	// 2. Ext-host attached but not ready yet: the frame is queued.
	const Key = KeyOfRelayedDocument(TaggedFileURI("file:///flow.ts"))!;

	expect(await WaitForRelayedDocument(Key, 10)).toBe("Unknown");

	expect(Frames).toEqual([]);

	// 3. Start hover while the document delta is still queued. Sky forwards
	//    immediately and the real Cocoon route waits for Delivered.
	const HoverTask = Hover.provideHover(
		{ uri: { toString: () => "file:///flow.ts" } },

		{ column: 8, lineNumber: 4 },

		Token,

		{ includeDeclaration: true },
	);

	expect(Invoke).toHaveBeenCalledWith(
		"MountainIPCInvoke",

		expect.objectContaining({ method: "language:provideHover" }),
	);

	expect(ProviderCalls).toBe(0);

	// 4. Mark ext-host ready: Cocoon flushes queued frames IN ORDER, waking the
	//    route so the provider runs and returns the hover result.
	MarkExtHostReady();

	expect(await WaitForRelayedDocument(Key, 30)).toBe("Delivered");

	expect(Frames).toHaveLength(1);

	// 5. Hover returns the provider result (NOT null).
	const Result = await HoverTask;

	expect(Result).toEqual({ contents: [{ value: "complete flow hover" }] });

	expect(ProviderCalls).toBe(1);

	// 6. Verify the call sequence: extensionHostMessage (delta) before
	//    provideHover.
	const Calls = Invoke.mock.calls.filter(
		([Cmd]) => Cmd === "MountainIPCInvoke",
	);

	const Methods = Calls.map(([, Args]) => Args?.method);

	expect(Methods).toContain("cocoon:extensionHostMessage");

	expect(Methods).toContain("language:provideHover");

	expect(Methods.indexOf("cocoon:extensionHostMessage")).toBeLessThan(
		Methods.indexOf("language:provideHover"),
	);
};
