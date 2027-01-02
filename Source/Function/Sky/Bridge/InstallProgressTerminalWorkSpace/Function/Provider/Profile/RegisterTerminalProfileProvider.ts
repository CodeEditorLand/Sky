/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Provider/Profile/RegisterTerminalProfileProvider.ts: registers one workbench terminal-profile provider for a Cocoon provider.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Provider/Profile/RegisterTerminalProfileProvider
 */

import { SkyTerminalAdapter } from "../../../../../../../Generated/Bridge/SkyBridgeAdapters/Terminal.js";
import {
	CelServiceKey,
	ReadCelService,
} from "../../../../Services.Registry.js";
import type ProgressTerminalWorkSpaceRuntime from "../../../Type/ProgressTerminalWorkSpaceRuntime.js";
import type TerminalProfileServiceLike from "../../../Type/TerminalProfileServiceLike.js";
import CocoonRequest from "../../Bridge/CocoonRequest.js";
import MarkProviderState from "../State/MarkProviderState.js";
import ReportProviderError from "../State/ReportProviderError.js";

/**
 * Registers one workbench terminal-profile provider for a Cocoon
 * provider. `createContributedTerminalProfile` sends
 * `$createContributedProfileTerminal` with the provider id and options;
 * the ext host creates the terminal through its own `$createTerminal`
 * path, so the reply is usually `undefined` and `Activated` is recorded
 * once the request settled without a transport error.
 */
export default (
	Runtime: ProgressTerminalWorkSpaceRuntime,
	Entry: {
		providerId: string;

		extensionId?: string;
	},
): void => {
	if (SkyTerminalAdapter.NativeExtensionHostOwns()) return;

	const Key = `profile:${Entry.providerId}`;

	try {
		const Service = ReadCelService(CelServiceKey.TerminalProfile) as
			TerminalProfileServiceLike | undefined;

		if (
			!Service ||
			typeof Service.registerTerminalProfileProvider !== "function"
		) {
			ReportProviderError(
				Runtime,

				Key,

				"ITerminalProfileService is not exposed on __CEL_SERVICES__; terminal profile callbacks are disabled",
			);

			return;
		}

		if (Runtime.ProviderDisposables.has(Key)) return;

		const Provider = {
			createContributedTerminalProfile: async (Options: unknown) => {
				MarkProviderState(Runtime, Key, "Requested");

				const Result = await CocoonRequest(
					"$createContributedProfileTerminal",

					{
						id: Entry.providerId,
						options: Options ?? {},
					},
				);

				if (!Result.ok) {
					ReportProviderError(
						Runtime,

						Key,

						"$createContributedProfileTerminal failed",
					);

					return undefined;
				}

				MarkProviderState(Runtime, Key, "Reply");

				MarkProviderState(Runtime, Key, "Activated");

				return Result.value;
			},
		};

		Runtime.ProviderDisposables.set(
			Key,

			Service.registerTerminalProfileProvider(
				Entry.extensionId || "",

				Entry.providerId,

				Provider,
			) ?? {},
		);

		MarkProviderState(Runtime, Key, "ProviderRegistered");
	} catch (Error) {
		ReportProviderError(
			Runtime,

			Key,

			`registerTerminalProfileProvider failed: ${String((Error as any)?.message ?? Error)}`,
		);
	}
};
