/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Provider/Link/RegisterTerminalLinkProvider.ts: registers the single workbench terminal-link provider when `ITerminalLinkProviderService` is exposed.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Provider/Link/RegisterTerminalLinkProvider
 */

import type ProgressTerminalWorkSpaceRuntime from "../../../Type/ProgressTerminalWorkSpaceRuntime.js";

import { SkyTerminalAdapter } from "../../../../../../../Generated/Bridge/SkyBridgeAdapters/Terminal.js";

import { CelServiceKey, ReadCelService } from "../../../../Services.Registry.js";

import type TerminalInstanceLike from "../../../Type/TerminalInstanceLike.js";

import type TerminalLinkProviderServiceLike from "../../../Type/TerminalLinkProviderServiceLike.js";

import ReportProviderError from "../State/ReportProviderError.js";

import MarkProviderState from "../State/MarkProviderState.js";

import HostIDOfInstance from "../../Terminal/Instance/HostIDOfInstance.js";

import CocoonRequest from "../../Bridge/CocoonRequest.js";

import CocoonNotify from "../../Bridge/CocoonNotify.js";

/**
 * Registers the single workbench terminal-link provider when
 * `ITerminalLinkProviderService` is exposed. `provideLinks` sends
 * `$provideLinks` with the Mountain host terminal id and maps the returned
 * DTOs to workbench links whose `activate` sends `$activateLink`.
 */
export default (Runtime: ProgressTerminalWorkSpaceRuntime): void => {
	if (SkyTerminalAdapter.NativeExtensionHostOwns()) return;

	try {
		const Service = ReadCelService(
			CelServiceKey.TerminalLinkProvider,
		) as TerminalLinkProviderServiceLike | undefined;

		if (
			!Service ||
			typeof Service.registerLinkProvider !== "function"
		) {
			ReportProviderError(
				Runtime,
				"link",

				"ITerminalLinkProviderService is not exposed on __CEL_SERVICES__; terminal link callbacks are disabled",
			);

			return;
		}

		if (Runtime.ProviderDisposables.has("link")) return;

		Runtime.ProviderDisposables.set(
			"link",

			Service.registerLinkProvider({
				provideLinks: async (
					Instance: TerminalInstanceLike,

					Line: string,
				) => {
					const HostID = HostIDOfInstance(Runtime, Instance);

					if (!HostID) {
						ReportProviderError(
							Runtime,
							"link",

							"provideLinks called without a Mountain host terminal id",
						);

						return [];
					}

					MarkProviderState(Runtime, "link", "Requested");

					const Result = await CocoonRequest("$provideLinks", {
						id: HostID,
						line: typeof Line === "string" ? Line : "",
					});

					if (!Result.ok) {
						ReportProviderError(Runtime, "link", "$provideLinks failed");

						return [];
					}

					MarkProviderState(Runtime, "link", "Reply");

					return (
						Array.isArray(Result.value)
							? Result.value
							: Array.isArray(Result.value?.value)
								? Result.value.value
								: []
					).map((DTO: any) => ({
						activate: () => {
							MarkProviderState(Runtime, "link", "Activated");

							CocoonNotify("$activateLink", {
								id: HostID,
								linkID: DTO?.id,
							});
						},

						id: DTO?.id,

						label:
							typeof DTO?.label === "string" ? DTO.label : "",

						length:
							typeof DTO?.length === "number"
								? DTO.length
								: 0,

						startIndex:
							typeof DTO?.startIndex === "number"
								? DTO.startIndex
								: 0,
					}));
				},
			}) ?? {},
		);

		MarkProviderState(Runtime, "link", "ProviderRegistered");
	} catch (Error) {
		ReportProviderError(
			Runtime,
			"link",

			`registerLinkProvider failed: ${String((Error as any)?.message ?? Error)}`,
		);
	}
};
