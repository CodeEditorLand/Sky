/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Value/OSC/OSCEnvJSONPattern.ts: matches OSC 633 `EnvJson`/`EnvJSON`; group 1 is the escaped JSON object, group 2 the nonce.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Value/OSC/OSCEnvJSONPattern
 */

/** Match OSC 633 `EnvJson`/`EnvJSON`; group 1 is the escaped JSON object, group 2 the nonce. */
const OSCEnvJSONPattern =
	/\x1b\]633;Env(?:JSON|Json);([^\x07\x1b]*);([^\x07\x1b]*)\x07/g;

export default OSCEnvJSONPattern;
