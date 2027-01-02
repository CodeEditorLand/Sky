/**
 * # Sky/Test/LspHoverFix/Function/CreateHoverInvoke.ts: builds the fake MountainIPCInvoke boundary over the real Cocoon hover route and ext-host relay.
 *
 * @module Test/LspHoverFix/Function/CreateHoverInvoke
 */

import { vi } from "vitest";

import LanguageFeatureRequests from "../../../../Cocoon/Source/Protocol/Reverse/Language/Feature/Function/LanguageFeatureRequests.js";
import DecodeExtensionHostMessage from "../../../../Cocoon/Source/Protocol/Server/Function/ExtHost/DecodeExtensionHostMessage.js";
import SendToExtHost from "../../../../Cocoon/Source/Protocol/Server/Function/ExtHost/SendToExtHost.js";
import TaggedFileURI from "./TaggedFileURI.js";

/** Handle used for the fake ExtHostLanguageFeatures proxy in the Cocoon route. */
const HoverHandle = 5;

/**
 * Builds the fake `MountainIPCInvoke` boundary used by the hover fixtures.
 *
 * - `language:provideHover`: translates the Sky wire payload back into the
 *   one-based reverse payload Mountain sends and runs the real Cocoon
 *   `LanguageFeatureRequests` `$provideHover` route (document readiness wait +
 *   `RetryMissingDocument`) against a fake ExtHostLanguageFeatures proxy.
 * - `cocoon:extensionHostMessage`: decodes the renderer frame with Cocoon's
 *   `DecodeExtensionHostMessage` and hands it to Cocoon's `SendToExtHost`
 *   (the Wind/Mountain transport itself is simulated at this boundary).
 * - Other methods return `undefined`.
 */
export default (
	ProvideHover: (...Args: any[]) => Promise<any>,
): ReturnType<typeof vi.fn> => {
	const Route = LanguageFeatureRequests()["$provideHover"];

	if (!Route) throw new Error("Cocoon $provideHover route is missing");

	const ReverseState: any = {
		ExtHostContext: {
			ExtHostLanguageFeatures: "ExtHostLanguageFeaturesShape",
		},

		RPC: {
			getProxy: () => ({ $provideHover: ProvideHover }),
		},
	};

	return vi.fn(async (Command: string, Args?: any) => {
		if (Command !== "MountainIPCInvoke") return undefined;

		const Payload = Args?.params?.[0];

		if (Args?.method === "cocoon:extensionHostMessage") {
			const Bytes = DecodeExtensionHostMessage(JSON.stringify(Payload));

			if (!SendToExtHost(Bytes)) {
				throw new Error("Cocoon ext-host frame queue is full");
			}

			return { success: true };
		}

		if (Args?.method === "language:provideHover") {
			const Position = Payload?.position ?? {};

			return Route.Run(
				[
					HoverHandle,

					TaggedFileURI(String(Payload?.uri ?? "")),

					{
						column: (Position.character ?? 0) + 1,

						lineNumber: (Position.line ?? 0) + 1,
					},

					Payload?.context ?? {},
				],

				ReverseState,
			);
		}

		return undefined;
	});
};
