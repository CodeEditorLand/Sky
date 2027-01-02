/**
 * # Sky/Test/EditorBridge/Function/ReadSourceTree.ts: reads a Rust module file plus every Rust file under its directory in sorted order.
 *
 * @module Test/EditorBridge/Function/ReadSourceTree
 */

import fs from "node:fs";

import path from "node:path";

import LandRoot from "../Value/LandRoot.js";

/** Reads `<Relative>.rs` plus every `.rs` file under `<Relative>/` in sorted order. */
export default (Relative: string): string => {
	const Files: string[] = [];

	const File = path.join(LandRoot, `${Relative}.rs`);

	if (fs.existsSync(File)) {
		Files.push(File);
	}

	const Tree = path.join(LandRoot, Relative);

	if (fs.existsSync(Tree) && fs.statSync(Tree).isDirectory()) {
		const Walk = (Dir: string): void => {
			for (const Entry of fs.readdirSync(Dir, { withFileTypes: true })) {
				const At = path.join(Dir, Entry.name);

				if (Entry.isDirectory()) {
					Walk(At);
				} else if (Entry.isFile() && Entry.name.endsWith(".rs")) {
					Files.push(At);
				}
			}
		};

		Walk(Tree);
	}

	Files.sort();

	return Files.map((At) => fs.readFileSync(At, "utf8")).join("\n");
};
