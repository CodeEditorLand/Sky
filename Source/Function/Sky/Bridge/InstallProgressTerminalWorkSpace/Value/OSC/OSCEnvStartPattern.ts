/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Value/OSC/OSCEnvStartPattern.ts: matches OSC 633 `EnvSingleStart`; group 1 is the clear flag, group 2 the nonce.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Value/OSC/OSCEnvStartPattern
 */

/** Match OSC 633 `EnvSingleStart`; group 1 is the clear flag, group 2 the nonce. */
const OSCEnvStartPattern =
	/\x1b\]633;EnvSingleStart;([^;\x07\x1b]*);([^\x07\x1b]*)\x07/g;

export default OSCEnvStartPattern;
