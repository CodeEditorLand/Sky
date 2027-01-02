/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Provider/Refresh/RefreshTerminalProviders.ts: refreshes the workbench terminal providers from Mountain's `Terminal.GetProviders` snapshot.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Provider/Refresh/RefreshTerminalProviders
 */

import type ProgressTerminalWorkSpaceRuntime from "../../../Type/ProgressTerminalWorkSpaceRuntime.js";

import { SkyTerminalAdapter } from "../../../../../../../Generated/Bridge/SkyBridgeAdapters/Terminal.js";

import ReportProviderError from "../State/ReportProviderError.js";

import RegisterTerminalLinkProvider from "../Link/RegisterTerminalLinkProvider.js";

import MountainEffect from "../../Bridge/MountainEffect.js";

import RegisterTerminalProfileProvider from "../Profile/RegisterTerminalProfileProvider.js";

import RegisterTerminalProfileEntry from "../Profile/RegisterTerminalProfileEntry.js";

import RegisterDefaultTerminalProfile from "../Profile/RegisterDefaultTerminalProfile.js";

import RegisterTerminalCompletionProvider from "../Completion/RegisterTerminalCompletionProvider.js";

import RegisterTerminalQuickFixProvider from "../QuickFix/RegisterTerminalQuickFixProvider.js";

import PruneProviderFamily from "../State/PruneProviderFamily.js";

/**
 * Refreshes the workbench terminal providers from Mountain's
 * `Terminal.GetProviders` snapshot. Registration is idempotent per key.
 * Missing services produce explicit ProviderErrors entries rather than
 * throwing.
 */
export default async (Runtime: ProgressTerminalWorkSpaceRuntime): Promise<void> => {
	// Under native RPC the stock `MainThreadTerminalService` owns terminal
	// provider registration and the workbench's default-profile resolution;
	// the provider snapshot and `land.default` override are non-native
	// fallback only.
	if (SkyTerminalAdapter.NativeExtensionHostOwns()) return;

	// The link provider is registered unconditionally when the service
	// exists: `$provideLinks` with zero Cocoon providers answers `[]`, and
	// link callbacks do not depend on the registration snapshot.
	RegisterTerminalLinkProvider(Runtime);

	try {
		const Result = await MountainEffect("Terminal.GetProviders", []);

		if (!Result.ok) {
			ReportProviderError(
				Runtime,
				"snapshot",

				"Terminal.GetProviders failed; terminal provider registrations were not refreshed",
			);

			return;
		}

		const Snapshot = Result.value;

		if (!Snapshot || typeof Snapshot !== "object") {
			ReportProviderError(
				Runtime,
				"snapshot",

				"Terminal.GetProviders returned no provider snapshot",
			);

			return;
		}

		Runtime.ProviderErrors.delete("snapshot");

		const Profiles = Array.isArray((Snapshot as any).profiles)
			? (Snapshot as any).profiles
			: [];

		const HasProfiles = Array.isArray((Snapshot as any).profiles);

		const Completions = Array.isArray((Snapshot as any).completions)
			? (Snapshot as any).completions
			: [];

		const HasCompletions = Array.isArray((Snapshot as any).completions);

		const QuickFixes = Array.isArray((Snapshot as any).quickFixes)
			? (Snapshot as any).quickFixes
			: [];

		const HasQuickFixes = Array.isArray((Snapshot as any).quickFixes);

		const SeenProfiles = new globalThis.Set<string>();

		const SeenCompletions = new globalThis.Set<string>();

		const SeenQuickFixes = new globalThis.Set<string>();

		for (const Entry of Profiles) {
			if (
				Entry &&
				typeof Entry.providerId === "string" &&
				Entry.providerId.length > 0
			) {
				SeenProfiles.add(`profile:${Entry.providerId}`);

				RegisterTerminalProfileProvider(Runtime, {
					extensionId:
						typeof Entry.extensionId === "string"
							? Entry.extensionId
							: "",

					providerId: Entry.providerId,
				});

				RegisterTerminalProfileEntry(Runtime, {
					extensionId:
						typeof Entry.extensionId === "string"
							? Entry.extensionId
							: "",

					providerId: Entry.providerId,

					title:
						typeof Entry.title === "string"
							? Entry.title
							: undefined,
				});
			}
		}

		const DefaultProfile = (Snapshot as any).defaultProfile;

		if (
			DefaultProfile &&
			typeof DefaultProfile === "object" &&
			typeof DefaultProfile.path === "string" &&
			DefaultProfile.path.length > 0
		) {
			SeenProfiles.add("profile:land.default");

			RegisterDefaultTerminalProfile(Runtime, {
				name:
					typeof DefaultProfile.name === "string"
						? DefaultProfile.name
						: undefined,

				path: DefaultProfile.path,
			});
		}

		for (const Entry of Completions) {
			if (
				Entry &&
				typeof Entry.providerId === "string" &&
				Entry.providerId.length > 0
			) {
				SeenCompletions.add(`completion:${Entry.providerId}`);

				RegisterTerminalCompletionProvider(Runtime, {
					extensionId:
						typeof Entry.extensionId === "string"
							? Entry.extensionId
							: "",

					providerId: Entry.providerId,

					triggerCharacters: Entry.triggerCharacters,
				});
			}
		}

		for (const Entry of QuickFixes) {
			if (
				Entry &&
				typeof Entry.providerId === "string" &&
				Entry.providerId.length > 0
			) {
				SeenQuickFixes.add(`quickFix:${Entry.providerId}`);

				RegisterTerminalQuickFixProvider(Runtime, {
					extensionId:
						typeof Entry.extensionId === "string"
							? Entry.extensionId
							: "",

					providerId: Entry.providerId,
				});
			}
		}

		if (HasProfiles) PruneProviderFamily(Runtime, "profile:", SeenProfiles);

		if (HasCompletions) {
			PruneProviderFamily(Runtime, "completion:", SeenCompletions);
		}

		if (HasQuickFixes) {
			PruneProviderFamily(Runtime, "quickFix:", SeenQuickFixes);
		}
	} catch {
		/* swallow - Mountain may not expose the snapshot yet */
	}
};
