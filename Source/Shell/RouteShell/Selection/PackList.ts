/**
 * # Sky/Source/Shell/RouteShell/Selection/PackList.ts: parses the `Pack` env value into lower-case pack names.
 *
 * @module Shell/RouteShell/Selection/PackList
 */

import { ReadEnvironment } from "@codeeditorland/common/Generated/EnvironmentRegistry/Reader.js";

/** Parse the `Pack` env value into lower-case pack names. */
export default (Env: NodeJS.ProcessEnv = ReadEnvironment()): string[] => {

	return (Env["Pack"] ?? "")
		.split(/\s+/)
		.map((Name) => Name.trim().toLowerCase())
		.filter(Boolean);
};
