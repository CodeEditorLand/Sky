/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Provider/Profile/RegisterDefaultTerminalProfile.ts: registers the built-in default terminal profile (`land.default`) from Mountain's resolved snapshot.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Provider/Profile/RegisterDefaultTerminalProfile
 */

import type ProgressTerminalWorkSpaceRuntime from "../../../Type/ProgressTerminalWorkSpaceRuntime.js";

import { SkyTerminalAdapter } from "../../../../../../../Generated/Bridge/SkyBridgeAdapters/Terminal.js";

import { CelServiceKey, ReadCelService } from "../../../../Services.Registry.js";

import type TerminalProfileServiceLike from "../../../Type/TerminalProfileServiceLike.js";

import ReportProviderError from "../State/ReportProviderError.js";

import MarkProviderState from "../State/MarkProviderState.js";

import MountainEffect from "../../Bridge/MountainEffect.js";

import RegisterTerminalProfileEntry from "./RegisterTerminalProfileEntry.js";

/**
 * Registers the built-in default terminal profile (`land.default`) from
 * Mountain's resolved `defaultProfile` snapshot and makes it the
 * workbench's programmatic default. The provider creates the terminal by
 * sending `$createContributedProfileTerminal` with `id: "land.default"`,
 * which Mountain answers with a native terminal spawned from the resolved
 * shell. Re-running with the same profile is idempotent.
 */
export default (Runtime: ProgressTerminalWorkSpaceRuntime, Profile: {
	name?: string;

	path?: string;
}): void => {
	if (SkyTerminalAdapter.NativeExtensionHostOwns()) return;

	const ProviderID = "land.default";

	const Key = `profile:${ProviderID}`;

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

				"ITerminalProfileService is not exposed on __CEL_SERVICES__; the default terminal profile provider is disabled",
			);

			return;
		}

		const Title =
			typeof Profile.name === "string" && Profile.name.length > 0
				? Profile.name
				: "Default";

		if (!Runtime.ProviderDisposables.has(Key)) {
			const Provider = {
				createContributedTerminalProfile: async (
					Options: unknown,
				) => {
					MarkProviderState(Runtime, Key, "Requested");

					const Result = await MountainEffect(
						"Terminal.CreateContributedProfileTerminal",

						{
							options: Options ?? {},
							providerId: ProviderID,
						},
					);

					if (!Result.ok) {
						ReportProviderError(
							Runtime,
							Key,

							"Terminal.CreateContributedProfileTerminal failed for land.default",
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
					"",

					ProviderID,

					Provider,
				) ?? {},
			);

			MarkProviderState(Runtime, Key, "ProviderRegistered");
		}

		RegisterTerminalProfileEntry(Runtime, {
			extensionId: "",
			providerId: ProviderID,
			title: Title,
		});

		if (
			!Runtime.ProviderDisposables.has("profile-override:land.default") &&
			typeof Service.overrideDefaultProfile === "function"
		) {
			Runtime.ProviderDisposables.set(
				"profile-override:land.default",

				Service.overrideDefaultProfile(
					"",

					ProviderID,
				) ?? {},
			);
		}
	} catch (Error) {
		ReportProviderError(
			Runtime,
			Key,

			`registerDefaultTerminalProfile failed: ${String((Error as any)?.message ?? Error)}`,
		);
	}
};
