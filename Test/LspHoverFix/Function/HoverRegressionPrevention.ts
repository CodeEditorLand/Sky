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
import DocumentDeltaFrame from "./DocumentDeltaFrame.js";
import FileURI from "./FileURI.js";

/** Assert the retry budget prevents the original repeated missing-document failure. */
export default async (): Promise<void> => {
	InstallFakeDOM();

	const { Registries, Services } = BuildServices();

	InstallFakeServices(Services);

	let FailureCount = 0;

	const Invoke = vi.fn(async (Command: string, Args?: any) => {
		if (Command !== "MountainIPCInvoke") return undefined;

		if (Args?.method === "language:provideHover") {
			FailureCount++;

			if (FailureCount <= 13) {
				// Simulate the original failure mode
				throw new Error(
					"Unable to retrieve document from URI 'file:///regression.ts'",
				);
			}

			return { contents: [{ value: "hover succeeds after fix" }] };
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

	// Pre-deliver document delta (the fix ensures this happens before provider call)
	ConfirmDeliveredRelayedFrame(
		DocumentDeltaFrame([FileURI("/regression.ts")]),
	);

	const Result = await Hover.provideHover(
		{ uri: { toString: () => "file:///regression.ts" } },

		{ column: 1, lineNumber: 1 },

		Token,

		{ includeDeclaration: false },
	);

	// With the fix, RetryMissingDocument retries and eventually succeeds
	// without the fix, it would fail 13 times and return null
	expect(Result).toEqual({
		contents: [{ value: "hover succeeds after fix" }],
	});

	expect(FailureCount).toBeGreaterThan(1); // Retries happened

	expect(FailureCount).toBeLessThanOrEqual(14); // But capped by retry budget
};
