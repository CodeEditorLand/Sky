/**
 * # Sky/Source/Shell/RouteShell/Derive/BundledVariantFor.ts: bundled pack variant for the active shell.
 *
 * @module Shell/RouteShell/Derive/BundledVariantFor
 */

import { ReadEnvironment } from "@codeeditorland/common/Generated/EnvironmentRegistry/Reader.js";

import Active from "../Selection/Active.js";

import PackList from "../Selection/PackList.js";

import RestBundleOn from "../Selection/RestBundleOn.js";

import type PackName from "../Type/PackName.js";

import type Variant from "../Type/Variant.js";

import ShellTable from "../Value/ShellTable.js";

import WorkbenchTypeOf from "./WorkbenchTypeOf.js";

/**
 * Bundled pack variant `pages/index.astro` prefers when `Boot=true`: the pack
 * name matching the active shell's workbench layout (`electron` or `browser`),
 * the variant's own pack for an explicit `Bundled/*` shell, else `null`.
 */
export default (
	Variant: Variant = Active(),

	Env: NodeJS.ProcessEnv = ReadEnvironment(),
): PackName | null => {
	if (Env["Boot"] !== "true") return null;

	if (RestBundleOn(Env)) return null;

	const Packs = PackList(Env);

	// An explicitly selected bundled shell keeps its own pack; the layout
	// lookup below derives from the shell shape and cannot distinguish the
	// four bundled pages from each other.
	if (Variant.startsWith("Bundled/")) {
		const OwnPack = ShellTable[Variant].Body.PackName;

		return OwnPack !== undefined && Packs.includes(OwnPack)
			? OwnPack
			: null;
	}

	const Type = WorkbenchTypeOf(Variant);

	if (Type !== "Electron" && Type !== "Browser") return null;

	const Name = Type.toLowerCase();

	return Packs.includes(Name) ? (Name as PackName) : null;
};
