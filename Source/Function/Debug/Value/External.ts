/**
 * # Sky/Source/Function/Debug/Value/External.ts: VS Code telemetry modules marked external in Rollup.
 *
 * @module Function/Debug/Value/External
 */

/** VS Code telemetry modules marked external in Rollup so they are not bundled. */
const External = [
	"monaco-editor",

	"@microsoft/1ds-post-js",

	"@microsoft/1ds-core-js",

	"@microsoft/1ds-signalr-js",
];

export default External;
