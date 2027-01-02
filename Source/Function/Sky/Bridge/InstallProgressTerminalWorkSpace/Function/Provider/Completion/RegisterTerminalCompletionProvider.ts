/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Provider/Completion/RegisterTerminalCompletionProvider.ts: registers one workbench terminal-completion provider for a Cocoon provider.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Provider/Completion/RegisterTerminalCompletionProvider
 */

import { SkyTerminalAdapter } from "../../../../../../../Generated/Bridge/SkyBridgeAdapters/Terminal.js";
import {
	CelServiceKey,
	ReadCelService,
} from "../../../../Services.Registry.js";
import type ProgressTerminalWorkSpaceRuntime from "../../../Type/ProgressTerminalWorkSpaceRuntime.js";
import type TerminalCompletionServiceLike from "../../../Type/TerminalCompletionServiceLike.js";
import CocoonRequest from "../../Bridge/CocoonRequest.js";
import MarkProviderState from "../State/MarkProviderState.js";
import ReportProviderError from "../State/ReportProviderError.js";

/**
 * Registers one workbench terminal-completion provider for a Cocoon
 * provider. `provideCompletions` sends `$provideTerminalCompletions` with
 * the provider id and `{ commandLine, cursorIndex }`, then maps the
 * ext-host `TerminalCompletionList` the same way the vanilla main thread
 * does (prefixed `provider`, preserved `resourceOptions`).
 */
export default (
	Runtime: ProgressTerminalWorkSpaceRuntime,
	Entry: {
		providerId: string;

		extensionId?: string;

		triggerCharacters?: unknown;
	},
): void => {
	if (SkyTerminalAdapter.NativeExtensionHostOwns()) return;

	const Key = `completion:${Entry.providerId}`;

	try {
		const Service = ReadCelService(CelServiceKey.TerminalCompletion) as
			TerminalCompletionServiceLike | undefined;

		if (
			!Service ||
			typeof Service.registerTerminalCompletionProvider !== "function"
		) {
			ReportProviderError(
				Runtime,

				Key,

				"ITerminalCompletionService is not exposed on __CEL_SERVICES__; terminal completion callbacks are disabled",
			);

			return;
		}

		if (Runtime.ProviderDisposables.has(Key)) return;

		const Provider = {
			id: Entry.providerId,

			provideCompletions: async (
				CommandLine: string,

				CursorIndex: number,
			) => {
				MarkProviderState(Runtime, Key, "Requested");

				const Result = await CocoonRequest(
					"$provideTerminalCompletions",

					{
						id: Entry.providerId,

						options: {
							commandLine:
								typeof CommandLine === "string"
									? CommandLine
									: "",

							cursorIndex:
								typeof CursorIndex === "number"
									? CursorIndex
									: 0,
						},
					},
				);

				if (!Result.ok) {
					ReportProviderError(
						Runtime,

						Key,

						"$provideTerminalCompletions failed",
					);

					return undefined;
				}

				MarkProviderState(Runtime, Key, "Reply");

				const Reply = Result.value;

				if (!Reply) return undefined;

				const Mapped = (
					Array.isArray(Reply.items)
						? Reply.items
						: Array.isArray(Reply)
							? Reply
							: []
				).map((Item: any) => ({
					provider: `ext:${Entry.providerId}`,
					...Item,
				}));

				if (Reply.resourceOptions) {
					const { cwd, globPattern, ...Rest } = Reply.resourceOptions;

					return {
						items: Mapped,

						resourceOptions: { ...Rest, cwd, globPattern },
					};
				}

				return Mapped;
			},
		};

		const TriggerCharacters = Array.isArray(Entry.triggerCharacters)
			? (Entry.triggerCharacters.filter(
					(Each: unknown) => typeof Each === "string",
				) as string[])
			: [];

		Runtime.ProviderDisposables.set(
			Key,

			Service.registerTerminalCompletionProvider(
				Entry.extensionId || Entry.providerId,

				Entry.providerId,

				Provider,
				...TriggerCharacters,
			) ?? {},
		);

		MarkProviderState(Runtime, Key, "ProviderRegistered");
	} catch (Error) {
		ReportProviderError(
			Runtime,

			Key,

			`registerTerminalCompletionProvider failed: ${String((Error as any)?.message ?? Error)}`,
		);
	}
};
