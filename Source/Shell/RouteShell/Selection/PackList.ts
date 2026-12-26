/**
 * # Sky/Source/Shell/RouteShell/Selection/PackList.ts: parses the `Pack` env value into lower-case pack names.
 *
 * @module Shell/RouteShell/Selection/PackList
 */

/** Parse the `Pack` env value into lower-case pack names. */
export default (Env: NodeJS.ProcessEnv = process.env): string[] => {

	return (Env["Pack"] ?? "")
		.split(/\s+/)
		.map((Name) => Name.trim().toLowerCase())
		.filter(Boolean);
};
