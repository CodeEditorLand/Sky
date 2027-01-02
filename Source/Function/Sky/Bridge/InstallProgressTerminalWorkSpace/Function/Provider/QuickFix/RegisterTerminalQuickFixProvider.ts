/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Provider/QuickFix/RegisterTerminalQuickFixProvider.ts: registers one workbench terminal quick-fix provider for a Cocoon provider.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Provider/QuickFix/RegisterTerminalQuickFixProvider
 */

import { SkyTerminalAdapter } from "../../../../../../../Generated/Bridge/SkyBridgeAdapters/Terminal.js";
import {
	CelServiceKey,
	ReadCelService,
} from "../../../../Services.Registry.js";
import type ProgressTerminalWorkSpaceRuntime from "../../../Type/ProgressTerminalWorkSpaceRuntime.js";
import type TerminalQuickFixServiceLike from "../../../Type/TerminalQuickFixServiceLike.js";
import CocoonRequest from "../../Bridge/CocoonRequest.js";
import MarkProviderState from "../State/MarkProviderState.js";
import ReportProviderError from "../State/ReportProviderError.js";
import ParseTerminalQuickFix from "./ParseTerminalQuickFix.js";

/**
 * Registers one workbench terminal quick-fix provider for a Cocoon
 * provider. The workbench calls `provideTerminalQuickFixes` with the
 * finished command, output lines and selector options; this mirrors the
 * vanilla main-thread matching (`commandLineMatcher` + `outputMatcher`)
 * and sends `$provideTerminalQuickFixes` with the match result.
 */
export default (
	Runtime: ProgressTerminalWorkSpaceRuntime,
	Entry: {
		providerId: string;

		extensionId?: string;
	},
): void => {
	if (SkyTerminalAdapter.NativeExtensionHostOwns()) return;

	const Key = `quickFix:${Entry.providerId}`;

	try {
		const Service = ReadCelService(CelServiceKey.TerminalQuickFix) as
			TerminalQuickFixServiceLike | undefined;

		if (
			!Service ||
			typeof Service.registerQuickFixProvider !== "function"
		) {
			ReportProviderError(
				Runtime,

				Key,

				"ITerminalQuickFixService is not exposed on __CEL_SERVICES__; terminal quick-fix callbacks are disabled",
			);

			return;
		}

		if (Runtime.ProviderDisposables.has(Key)) return;

		const Provider = {
			provideTerminalQuickFixes: async (
				TerminalCommand: any,

				Lines: string[] | undefined,

				Options: any,
			) => {
				try {
					if (!Options || typeof Options !== "object") {
						return undefined;
					}

					if (
						Array.isArray(Options.outputMatcher) &&
						Options.outputMatcher.length > 40
					) {
						Options.outputMatcher.length = 40;
					}

					if (!Options.commandLineMatcher) return undefined;

					const CommandLine =
						typeof TerminalCommand?.command === "string"
							? TerminalCommand.command
							: "";

					const CommandLineMatch = CommandLine.match(
						Options.commandLineMatcher,
					);

					if (!CommandLineMatch || !Array.isArray(Lines)) {
						return undefined;
					}

					let OutputMatch: any;

					const OutputMatcher = Options.outputMatcher;

					if (OutputMatcher) {
						const Match = Lines.join("\n").match(
							OutputMatcher.lineMatcher,
						);

						if (Match) {
							OutputMatch = {
								outputLines: Lines,

								regexMatch: Match,
							};
						}
					}

					if (!OutputMatch) return undefined;

					MarkProviderState(Runtime, Key, "Requested");

					const Result = await CocoonRequest(
						"$provideTerminalQuickFixes",

						{
							id: Entry.providerId,

							matchResult: {
								commandLine: CommandLine,
								commandLineMatch: CommandLineMatch,
								outputMatch: OutputMatch,
							},
						},
					);

					if (!Result.ok) {
						ReportProviderError(
							Runtime,

							Key,

							"$provideTerminalQuickFixes failed",
						);

						return undefined;
					}

					MarkProviderState(Runtime, Key, "Reply");

					if (!Result.value) return undefined;

					const IsArray = Array.isArray(Result.value);

					const Parsed = (IsArray ? Result.value : [Result.value])
						.map((Fix: any) =>
							ParseTerminalQuickFix(
								Entry.providerId,

								Entry.extensionId ?? "",

								Fix,
							),
						)
						.filter(Boolean);

					return IsArray ? Parsed : Parsed[0];
				} catch {
					return undefined;
				}
			},
		};

		Runtime.ProviderDisposables.set(
			Key,

			Service.registerQuickFixProvider(
				Entry.providerId,

				Provider,
			) ?? {},
		);

		MarkProviderState(Runtime, Key, "ProviderRegistered");
	} catch (Error) {
		ReportProviderError(
			Runtime,

			Key,

			`registerQuickFixProvider failed: ${String((Error as any)?.message ?? Error)}`,
		);
	}
};
