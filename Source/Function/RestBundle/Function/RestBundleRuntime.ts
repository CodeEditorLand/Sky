/**
 * # Sky/Source/Function/RestBundle/Function/RestBundleRuntime.ts: resolves runtime URLs for a validated manifest.
 *
 * @module Function/RestBundle/Function/RestBundleRuntime
 */

import { dirname, resolve } from "node:path";

import type RestBundleManifest from "../Type/Manifest.js";

import type RestBundleRuntimeInfo from "../Type/RuntimeInfo.js";

import AbsoluteUrl from "./AbsoluteUrl.js";

/** Resolve the runtime URLs for a validated manifest. */
export default (
	Manifest: RestBundleManifest,

	ManifestPath: string,
): RestBundleRuntimeInfo => {
	const Directory = dirname(resolve(ManifestPath));

	const Bundled = Manifest.mode === "bundled";

	// Sky mounts a bundled manifest at `/RestBundle/<variant>/` (outside
	// `Static/`, which Mountain's frontend materializer rebuilds from Rest's
	// tree); every URL the manifest declared under its own base is rebased to
	// that mount. Runtime-only assets that stay in the compiled tree keep their
	// `/Static/Application/` URLs because they are not under `manifest.base`.
	// Modules mode keeps the manifest URLs untouched.
	const Base = Bundled ? `/RestBundle/${Manifest.variant}/` : Manifest.base;

	const Rebase = (Value: string | undefined): string | undefined => {
		if (Value === undefined) return undefined;

		const Absolute = AbsoluteUrl(Value, Manifest.base);

		if (Absolute === Manifest.base) return Base;

		if (Absolute.startsWith(Manifest.base)) {
			return `${Base}${Absolute.slice(Manifest.base.length)}`;
		}

		return Absolute;
	};

	const VscodeFileRootRaw = Rebase(Manifest.runtime.vscodeFileRoot)!;

	const VscodeFileRoot = VscodeFileRootRaw.endsWith("/")
		? VscodeFileRootRaw
		: `${VscodeFileRootRaw}/`;

	return {
		Base,

		Directory,

		Entry: Manifest.entry,

		EntryUrl: `${Base}${Manifest.entry}`,

		Manifest,

		ManifestPath: resolve(ManifestPath),

		Mode: Manifest.mode,

		Nls: Rebase(Manifest.runtime.nls),

		Product: Rebase(Manifest.runtime.product),

		Variant: Manifest.variant,

		VscodeFileRoot,

		WorkerBase: Manifest.runtime.workerBase,
	};
};
