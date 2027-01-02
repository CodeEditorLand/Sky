/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Value/OSC/OSCEndPattern.ts: matches OSC 633 `D` with an optional exit code; group 1 is the code when present.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Value/OSC/OSCEndPattern
 */

/** Match OSC 633 `D` with an optional exit code; group 1 is the code when present. */
const OSCEndPattern = /\x1b\]633;D(?:;(-?\d+))?\x07/g;

export default OSCEndPattern;
