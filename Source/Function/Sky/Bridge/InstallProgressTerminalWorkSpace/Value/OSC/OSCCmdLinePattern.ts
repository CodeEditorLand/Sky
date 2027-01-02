/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Value/OSC/OSCCmdLinePattern.ts: matches OSC 633 `E` with the command line; group 1 is the escaped command, group 2 the optional nonce.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Value/OSC/OSCCmdLinePattern
 */

/** Match OSC 633 `E` with the command line; group 1 is the escaped command, group 2 the optional nonce. */
const OSCCmdLinePattern =
	/\x1b\]633;E;([^;\x07\x1b]*)(?:;([^\x07\x1b]*))?\x07/g;

export default OSCCmdLinePattern;
