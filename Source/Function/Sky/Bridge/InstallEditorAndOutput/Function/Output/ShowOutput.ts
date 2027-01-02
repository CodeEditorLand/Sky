/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/Output/ShowOutput.ts: reveals the Output panel and switches to the requested channel through IOutputService or the workbench command.
 *
 * @module Bridge/InstallEditorAndOutput/Function/Output/ShowOutput
 */

import type { OutputShowDTO } from "@codeeditorland/common/Generated/Contract/CrossLanguage/Output.js";

import type OutputRuntime from "../../Type/OutputRuntime.js";

import { ReadCelService } from "../../../Services.Registry.js";

import SwallowCatch from "../SwallowCatch.js";

export default (
	Runtime: OutputRuntime,

	Payload: OutputShowDTO,
): void => {
	const { GetWorkbench } = Runtime.Dependencies;

	if (Payload.visible === false) return;

	const Channel = Payload.channel;

	// Prefer the live IOutputService - `showChannel(id, preserveFocus)`
	// reveals the panel AND switches to the requested channel, which
	// the generic `workbench.action.output.show` command can't do
	// without an extra argument shape that varies by VS Code version.
	try {
		const Services: any = ReadCelService();

		if (
			Channel &&
			typeof Services?.Output?.showChannel === "function"
		) {
			const Result = Services.Output.showChannel(
				Channel,

				Payload.preserveFocus === true,
			);

			if (Result && typeof Result.catch === "function") {
				Result.catch(() => {});
			}

			return;
		}
	} catch {
		/* fall through to the workbench command */
	}

	const Wb = GetWorkbench();

	if (!Wb) return;

	SwallowCatch(
		Wb.commands.executeCommand("workbench.action.output.show"),
	);
};
