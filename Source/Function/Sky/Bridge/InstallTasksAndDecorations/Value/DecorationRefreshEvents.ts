/**
 * # Sky/Source/Function/Sky/Bridge/InstallTasksAndDecorations/Value/DecorationRefreshEvents.ts: DOM events that refresh every file decoration as a fallback
 *
 * @module Bridge/InstallTasksAndDecorations/Value/DecorationRefreshEvents
 */

/** DOM events that refresh every file decoration when no targeted resources are given. */
const DecorationRefreshEvents = [
	"cel:vfs:fileChange",

	"cel:documents:saved",

	"cel:documents:renamed",

	"cel:extensions:installed",

	"cel:extensions:uninstalled",

	"cel:configuration:changed",

	"cel:workspace:enter",
];

export default DecorationRefreshEvents;
