/**
 * # Sky/Test/LspHoverFix/Function/HoverRetryMissingDocument.ts: test body for hover retrying a transient missing-document provider failure.
 *
 * @module Test/LspHoverFix/Function/HoverRetryMissingDocument
 */

import { expect, vi } from "vitest";

import { ConfirmDeliveredRelayedFrame } from "../../../../Cocoon/Source/Protocol/Server/Function/ExtHost/DocumentRelayReadiness.js";
import InstallLanguageFeatures from "../../../Source/Function/Sky/Bridge/InstallLanguageFeatures.js";
import { InstallFakeDOM, InstallFakeServices } from "../../FakeBridge.js";
import BuildServices from "./BuildServices.js";
import DocumentDeltaFrame from "./DocumentDeltaFrame.js";
import FileURI from "./FileURI.js";

/** Assert hover retries a transient missing-document provider failure and returns the retried result. */
export default async (): Promise<void> => {
	InstallFakeDOM();

	const { Registries, Services } = BuildServices();

	InstallFakeServices(Services);

	let ProviderCalls = 0;

	const MissingDocumentError = () =>
		new Error("Unable to retrieve document from URI 'file:///retry.ts'");

	const Invoke = vi.fn(async (Command: string, Args?: any) => {
		if (Command !== "MountainIPCInvoke") return undefined;

		if (Args?.method === "language:provideHover") {
			ProviderCalls++;

			if (ProviderCalls < 3) {
				throw MissingDocumentError();
			}

			return { contents: [{ value: "hover after retry" }] };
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

	// Pre-deliver the document delta
	ConfirmDeliveredRelayedFrame(DocumentDeltaFrame([FileURI("/retry.ts")]));

	const Result = await Hover.provideHover(
		{ uri: { toString: () => "file:///retry.ts" } },

		{ column: 5, lineNumber: 3 },

		Token,

		{ includeDeclaration: false },
	);

	// Should succeed after retries (Cocoon's RetryMissingDocument fix)
	expect(Result).toEqual({ contents: [{ value: "hover after retry" }] });

	expect(ProviderCalls).toBe(3);
};
