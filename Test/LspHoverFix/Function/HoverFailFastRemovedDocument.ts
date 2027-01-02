/**
 * # Sky/Test/LspHoverFix/Function/HoverFailFastRemovedDocument.ts: test body for hover failing fast for a removed document without invoking the provider.
 *
 * @module Test/LspHoverFix/Function/HoverFailFastRemovedDocument
 */

import { expect, vi } from "vitest";

import { ConfirmDeliveredRelayedFrame } from "../../../../Cocoon/Source/Protocol/Server/Function/ExtHost/DocumentRelayReadiness.js";
import InstallLanguageFeatures from "../../../Source/Function/Sky/Bridge/InstallLanguageFeatures.js";
import { InstallFakeDOM, InstallFakeServices } from "../../FakeBridge.js";
import BuildServices from "./BuildServices.js";
import CreateHoverInvoke from "./CreateHoverInvoke.js";
import DocumentDeltaFrame from "./DocumentDeltaFrame.js";
import FileURI from "./FileURI.js";

/** Assert hover skips a removed document without invoking the provider. */
export default async (): Promise<void> => {
	InstallFakeDOM();

	const { Registries, Services } = BuildServices();

	InstallFakeServices(Services);

	let ProviderCalls = 0;

	const Invoke = CreateHoverInvoke(async () => {
		ProviderCalls++;

		throw new Error(
			"Unable to retrieve document from URI 'file:///removed.ts'",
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

	// Deliver then remove the document.
	ConfirmDeliveredRelayedFrame(DocumentDeltaFrame([FileURI("/removed.ts")]));

	ConfirmDeliveredRelayedFrame(
		DocumentDeltaFrame([], [FileURI("/removed.ts")]),
	);

	const Result = await Hover.provideHover(
		{ uri: { toString: () => "file:///removed.ts" } },

		{ column: 1, lineNumber: 1 },

		Token,

		{ includeDeclaration: false },
	);

	// Cocoon's language-feature route skips a Removed document and returns
	// undefined; Sky's HoverProvider converts a falsy reply to null.
	expect(Result).toBeNull();

	expect(ProviderCalls).toBe(0);
};
