/**
 * # Sky/Test/LspHoverFix/Function/HoverRegressionPrevention.ts: test body for preventing the original repeated missing-document hover failure.
 *
 * @module Test/LspHoverFix/Function/HoverRegressionPrevention
 */

import { expect, vi } from "vitest";

import { ConfirmDeliveredRelayedFrame } from "../../../../Cocoon/Source/Protocol/Server/Function/ExtHost/DocumentRelayReadiness.js";
import InstallLanguageFeatures from "../../../Source/Function/Sky/Bridge/InstallLanguageFeatures.js";
import { InstallFakeDOM, InstallFakeServices } from "../../FakeBridge.js";
import BuildServices from "./BuildServices.js";
import CreateHoverInvoke from "./CreateHoverInvoke.js";
import DocumentDeltaFrame from "./DocumentDeltaFrame.js";
import FileURI from "./FileURI.js";

/** Assert the retry budget prevents the original repeated missing-document failure. */
export default async (): Promise<void> => {
	InstallFakeDOM();

	const { Registries, Services } = BuildServices();

	InstallFakeServices(Services);

	let FailureCount = 0;

	const Invoke = CreateHoverInvoke(async () => {
		FailureCount++;

		// Simulate the original repeated missing-document failure mode.
		throw new Error(
			"Unable to retrieve document from URI 'file:///regression.ts'",
		);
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

	// Pre-deliver the document delta so the route reaches RetryMissingDocument
	// rather than skipping the provider as an unknown document.
	ConfirmDeliveredRelayedFrame(
		DocumentDeltaFrame([FileURI("/regression.ts")]),
	);

	const Result = await Hover.provideHover(
		{ uri: { toString: () => "file:///regression.ts" } },

		{ column: 1, lineNumber: 1 },

		Token,

		{ includeDeclaration: false },
	);

	// Document.MissingRetry is 400 ms / 80 ms: MaxAttempts derives as
	// floor(400 / 80) + 1 = 6, and the 0/80/240/560 ms schedule exhausts the
	// 400 ms deadline after four provider attempts. The route rethrows and
	// Sky's fallback provider returns null; unlike the original failure mode,
	// the call count stays bounded well below 13.
	expect(Result).toBeNull();

	expect(FailureCount).toBeGreaterThan(1); // Retries happened

	expect(FailureCount).toBeLessThanOrEqual(4); // Capped by the retry budget
};
