/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Provider/QuickFix/ParseTerminalQuickFix.ts: converts one ext-host quick-fix DTO into the workbench `ITerminalQuickFix` shape.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Provider/QuickFix/ParseTerminalQuickFix
 */

import {
	CelServiceKey,
	ReadCelService,
} from "../../../../Services.Registry.js";

/**
 * Converts one ext-host quick-fix DTO into the workbench
 * `ITerminalQuickFix` shape (`id`, `type`, `source`, plus the DTO fields;
 * a URI is revived through the exposed workbench URI class).
 */
export default (
	ProviderID: string,

	ExtensionID: string,

	Fix: any,
): any => {
	if (!Fix || typeof Fix !== "object") return undefined;

	const FixCopy = { ...Fix };

	let Type = 0; // TerminalQuickFixType.TerminalCommand

	if (FixCopy.uri) {
		try {
			const URIType = ReadCelService(CelServiceKey.URI);

			if (typeof URIType?.revive === "function") {
				FixCopy.uri = URIType.revive(FixCopy.uri);
			}
		} catch {
			/* keep the raw URI component object */
		}

		Type = 1; // TerminalQuickFixType.Opener
	} else if (FixCopy.id !== undefined) {
		Type = 3; // TerminalQuickFixType.VscodeCommand
	}

	return { id: ProviderID, type: Type, source: ExtensionID, ...FixCopy };
};
