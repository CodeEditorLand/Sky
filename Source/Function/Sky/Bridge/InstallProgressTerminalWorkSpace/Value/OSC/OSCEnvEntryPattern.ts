/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Value/OSC/OSCEnvEntryPattern.ts: matches one OSC 633 `EnvSingleEntry`; groups 1/2 are key/value, group 3 the nonce.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Value/OSC/OSCEnvEntryPattern
 */

/** Match one OSC 633 `EnvSingleEntry`; groups 1/2 are key/value, group 3 the nonce. */
const OSCEnvEntryPattern =
	/\x1b\]633;EnvSingleEntry;([^;\x07\x1b]*);([^;\x07\x1b]*);([^\x07\x1b]*)\x07/g;

export default OSCEnvEntryPattern;
