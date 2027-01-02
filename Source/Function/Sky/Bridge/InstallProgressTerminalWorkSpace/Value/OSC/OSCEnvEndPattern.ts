/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Value/OSC/OSCEnvEndPattern.ts: matches OSC 633 `EnvSingleEnd`; group 1 is the nonce.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Value/OSC/OSCEnvEndPattern
 */

/** Match OSC 633 `EnvSingleEnd`; group 1 is the nonce. */
const OSCEnvEndPattern = /\x1b\]633;EnvSingleEnd;([^\x07\x1b]*)\x07/;

export default OSCEnvEndPattern;
