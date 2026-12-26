/**
 * # Sky/Source/Function/Debug/Value/Static.ts: static-asset copy rows for the Sky `Public` directory.
 *
 * @module Function/Debug/Value/Static
 */

import { join } from "node:path";

import WorkingDirectory from "./WorkingDirectory.js";

// Ensure forward slashes for glob patterns
const toGlob = (p: string) => p.split(/\\/).join("/");

/** Static-asset copy rows for `Public`; the Rest tree is not copied. */
const Static = [
	{

		dest: ".",

		options: {},

		src: toGlob(join(WorkingDirectory, "Public")),
	},
];

export default Static;
