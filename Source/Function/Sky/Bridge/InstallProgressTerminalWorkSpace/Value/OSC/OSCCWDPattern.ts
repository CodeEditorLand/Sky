/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Value/OSC/OSCCWDPattern.ts: matches OSC 633 `P` with `Cwd=`/`cwd=`; group 1 is the path, group 2 the optional nonce.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Value/OSC/OSCCWDPattern
 */

/** Match OSC 633 `P` with `Cwd=`/`cwd=`; group 1 is the path, group 2 the optional nonce. */
const OSCCWDPattern =
	/\x1b\]633;P;(?:Cwd|cwd)=([^;\x07\x1b]*)(?:;([^\x07\x1b]*))?\x07/g;

export default OSCCWDPattern;
