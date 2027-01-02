/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/ShellIntegration/UnescapeOSC633.ts: decodes OSC 633 `\xNN` hex escapes and `\\` backslash escapes.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/ShellIntegration/UnescapeOSC633
 */

/** Decodes OSC 633 `\xNN` hex escapes and `\\` backslash escapes. */
export default (Text: string): string => {
	try {
		return Text.replace(
			/\\(\\|x([0-9a-fA-F]{2}))/g,

			(_Whole: string, Kind: string, Hex: string | undefined) =>
				Hex ? String.fromCharCode(Number.parseInt(Hex, 16)) : Kind,
		);
	} catch {
		return Text;
	}
};
