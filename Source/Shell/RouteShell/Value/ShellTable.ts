/**
 * # Sky/Source/Shell/RouteShell/Value/ShellTable.ts: the Sky shell table mapped onto Wind's Route catalog.
 *
 * @module Shell/RouteShell/Value/ShellTable
 */

import Row from "../Internal/Row.js";

import type ShellRow from "../Type/ShellRow.js";

import type Variant from "../Type/Variant.js";

/** The Sky shell table: every shell preserved as a mapping onto Wind's Route catalog. */
const ShellTable: Readonly<Record<Variant, ShellRow>> = {

	Browser: Row("Browser", "/Browser", "R1", ["R1", "R15", "R23", "R40"]),

	BrowserProxy: Row("BrowserProxy", "/BrowserProxy", "R8", ["R8"]),

	"Bundled/Browser": Row(
		"Bundled/Browser",

		"/Bundled/Browser",

		"R40",

		["R23", "R40"],

		{
			Boot: true,

			PackName: "browser",
		},
	),

	"Bundled/Electron": Row(
		"Bundled/Electron",

		"/Bundled/Electron",

		"R7",

		["R7"],

		{ Boot: true, PackName: "electron" },
	),

	"Bundled/Sessions": Row(
		"Bundled/Sessions",

		"/Bundled/Sessions",

		"R40",

		["R40"],

		{ Boot: true, PackName: "sessions" },
	),

	"Bundled/Workbench": Row(
		"Bundled/Workbench",

		"/Bundled/Workbench",

		"R30",

		["R5", "R14", "R30", "R31", "R32", "R39"],

		{ Boot: true, PackName: "workbench" },
	),

	Electron: Row("Electron", "/Electron", "R7", ["R7"]),

	Mountain: Row("Mountain", "/Mountain", "R3", [
		"R2",

		"R3",

		"R4",

		"R5",

		"R6",

		"R9",

		"R10",

		"R11",

		"R12",

		"R14",

		"R16",

		"R17",

		"R18",

		"R20",

		"R21",

		"R22",

		"R24",

		"R25",

		"R26",

		"R27",

		"R28",

		"R29",

		"R30",

		"R31",

		"R32",

		"R35",

		"R36",

		"R37",

		"R38",

		"R39",

		"R41",

		"R42",

		"R43",
	]),

	"Mountain/WebviewHost": Row(
		"Mountain/WebviewHost",

		"/Mountain/WebviewHost",

		"R35",

		["R35", "R36", "R37"],
	),

	Node: Row("Node", "/Node", "R33", ["R13", "R33", "R34"]),
};

export default ShellTable;
