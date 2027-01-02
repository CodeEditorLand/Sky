/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Provider/Profile/RegisterTerminalProfileEntry.ts: creates the workbench contributed-profile entry for one profile provider.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Provider/Profile/RegisterTerminalProfileEntry
 */

import { SkyTerminalAdapter } from "../../../../../../../Generated/Bridge/SkyBridgeAdapters/Terminal.js";
import {
	CelServiceKey,
	ReadCelService,
} from "../../../../Services.Registry.js";
import type ProgressTerminalWorkSpaceRuntime from "../../../Type/ProgressTerminalWorkSpaceRuntime.js";
import ReportProviderError from "../State/ReportProviderError.js";

/**
 * Creates the workbench contributed-profile entry for one profile provider
 * so it appears in the terminal profile list. `registerInternalContributedProfile`
 * is the non-persistent workbench API for entries that are not backed by a
 * `contributes.terminal` contribution. The snapshot carries no title, so
 * the provider id is used.
 */
export default (
	Runtime: ProgressTerminalWorkSpaceRuntime,
	Entry: {
		providerId: string;

		extensionId?: string;

		title?: string;
	},
): void => {
	if (SkyTerminalAdapter.NativeExtensionHostOwns()) return;

	const Key = `profile:${Entry.providerId}`;

	if (Runtime.ProfileEntries.has(Key)) return;

	try {
		const Service = ReadCelService(CelServiceKey.TerminalProfile) as
			| {
					registerInternalContributedProfile?: (Profile: {
						extensionIdentifier: string;

						id: string;

						title: string;
					}) => { dispose?: () => void };
			  }
			| undefined;

		const Register = Service?.registerInternalContributedProfile;

		if (typeof Register !== "function" || !Service) return;

		Runtime.ProfileEntries.set(
			Key,

			Register.call(Service, {
				extensionIdentifier: Entry.extensionId || "",
				id: Entry.providerId,
				title:
					typeof Entry.title === "string" && Entry.title.length > 0
						? Entry.title
						: Entry.providerId,
			}) ?? {},
		);
	} catch (Error) {
		ReportProviderError(
			Runtime,

			Key,

			`registerInternalContributedProfile failed: ${String((Error as any)?.message ?? Error)}`,
		);
	}
};
