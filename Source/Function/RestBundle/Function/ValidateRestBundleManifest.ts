/**
 * # Sky/Source/Function/RestBundle/Function/ValidateRestBundleManifest.ts: validates a manifest document.
 *
 * @module Function/RestBundle/Function/ValidateRestBundleManifest
 */

import type RestBundleFile from "../Type/File.js";

import type RestBundleManifest from "../Type/Manifest.js";

import type RestBundleMode from "../Type/Mode.js";

import type RestBundleRuntimeDeclaration from "../Type/RuntimeDeclaration.js";

import type RestBundleVariant from "../Type/Variant.js";

import RestBundleModes from "../Value/Modes.js";

import RestBundleSchema from "../Value/Schema.js";

import RestBundleVariants from "../Value/Variants.js";

import AbsoluteUrl from "./AbsoluteUrl.js";

import Fail from "./Fail.js";

const FileKinds = new Set([
	"entry",

	"chunk",

	"css",

	"worker",

	"wasm",

	"nls",

	"product",

	"asset",

	"sourcemap",
]);

const RelativePathPattern = /^[A-Za-z0-9._~\-/]+$/;

const UrlPathPattern = /^\/[A-Za-z0-9._~\-/]*$/;

const Sha256Pattern = /^[0-9a-f]{64}$/;

/** True when the value is a safe absolute URL path with no `.`/`..` segments. */
const IsSafeUrlPath = (Value: string): boolean =>
	UrlPathPattern.test(Value) &&
	Value.split("/").every((Segment) => Segment !== "." && Segment !== "..");

/** True when the value is a non-array object. */
const IsRecord = (Value: unknown): Value is Record<string, unknown> =>
	typeof Value === "object" && Value !== null && !Array.isArray(Value);

/** True when the value is a safe relative `/`-separated path with no `.`/`..` segments. */
const IsRelativePath = (Value: unknown): Value is string =>
	typeof Value === "string" &&
	Value.length > 0 &&
	RelativePathPattern.test(Value) &&
	!Value.startsWith("/") &&
	!Value.includes("\\") &&
	Value.split("/").every(
		(Segment) => Segment.length > 0 && Segment !== "." && Segment !== "..",
	);

/** Normalise a leading `./` on the entry path. */
const NormaliseEntry = (Value: string): string =>
	Value.startsWith("./") ? Value.slice(2) : Value;

/** Validate the manifest document and return its typed form. */
export default (
	Value: unknown,

	ManifestPath: string,
): RestBundleManifest => {
	if (!IsRecord(Value)) {
		return Fail(`${ManifestPath}: manifest must be a JSON object`);
	}

	const Document = Value as Record<string, unknown>;

	if (Document["schema"] !== RestBundleSchema) {
		return Fail(
			`${ManifestPath}: unsupported schema ${JSON.stringify(Document["schema"])} (expected ${RestBundleSchema})`,
		);
	}

	const Variant = Document["variant"];

	if (
		typeof Variant !== "string" ||
		!(RestBundleVariants as readonly string[]).includes(Variant)
	) {
		return Fail(
			`${ManifestPath}: unknown variant ${JSON.stringify(Variant)} (expected ${RestBundleVariants.join("|")})`,
		);
	}

	const Mode = Document["mode"];

	if (
		typeof Mode !== "string" ||
		!(RestBundleModes as readonly string[]).includes(Mode)
	) {
		return Fail(
			`${ManifestPath}: unknown mode ${JSON.stringify(Mode)} (expected ${RestBundleModes.join("|")})`,
		);
	}

	const Base = Document["base"];

	if (
		typeof Base !== "string" ||
		!IsSafeUrlPath(Base) ||
		!Base.startsWith("/") ||
		!Base.endsWith("/")
	) {
		return Fail(
			`${ManifestPath}: base must be an absolute URL path ending in "/" (got ${JSON.stringify(Base)})`,
		);
	}

	const EntryRaw = Document["entry"];

	if (typeof EntryRaw !== "string" || EntryRaw.length === 0) {
		return Fail(`${ManifestPath}: entry must be a non-empty string`);
	}

	const Entry = NormaliseEntry(EntryRaw);

	if (!IsRelativePath(Entry)) {
		return Fail(
			`${ManifestPath}: entry must be a relative path without ".." (got ${JSON.stringify(EntryRaw)})`,
		);
	}

	const FilesRaw = Document["files"];

	if (!Array.isArray(FilesRaw)) {
		return Fail(`${ManifestPath}: files must be an array`);
	}

	const Files: RestBundleFile[] = [];

	const Seen = new Set<string>();

	for (const Row of FilesRaw) {
		if (!IsRecord(Row)) {
			return Fail(`${ManifestPath}: files rows must be objects`);
		}

		const FilePath = Row["path"];

		if (!IsRelativePath(FilePath)) {
			return Fail(
				`${ManifestPath}: files[].path must be a relative path without ".." (got ${JSON.stringify(FilePath)})`,
			);
		}

		if (Seen.has(FilePath)) {
			return Fail(`${ManifestPath}: duplicate files[].path ${FilePath}`);
		}

		Seen.add(FilePath);

		const Kind = Row["kind"];

		if (typeof Kind !== "string" || !FileKinds.has(Kind)) {
			return Fail(
				`${ManifestPath}: files[].kind for ${FilePath} is invalid (got ${JSON.stringify(Kind)})`,
			);
		}

		const Bytes = Row["bytes"];

		if (
			typeof Bytes !== "number" ||
			!Number.isInteger(Bytes) ||
			Bytes < 0
		) {
			return Fail(
				`${ManifestPath}: files[].bytes for ${FilePath} must be a non-negative integer`,
			);
		}

		const Sha256 = Row["sha256"];

		if (typeof Sha256 !== "string" || !Sha256Pattern.test(Sha256)) {
			return Fail(
				`${ManifestPath}: files[].sha256 for ${FilePath} must be 64 lowercase hex characters`,
			);
		}

		Files.push({
			bytes: Bytes,
			kind: Kind,
			path: FilePath,
			sha256: Sha256,
		});
	}

	if (Mode === "bundled") {
		if (Files.length === 0) {
			return Fail(`${ManifestPath}: bundled manifest declares no files`);
		}

		if (!Seen.has(Entry)) {
			return Fail(
				`${ManifestPath}: entry ${Entry} is not listed in files`,
			);
		}
	}

	const RuntimeRaw = Document["runtime"];

	if (!IsRecord(RuntimeRaw)) {
		return Fail(`${ManifestPath}: runtime must be an object`);
	}

	const VscodeFileRootRaw = RuntimeRaw["vscodeFileRoot"];

	if (
		typeof VscodeFileRootRaw !== "string" ||
		VscodeFileRootRaw.length === 0
	) {
		return Fail(
			`${ManifestPath}: runtime.vscodeFileRoot must be a non-empty string`,
		);
	}

	const VscodeFileRoot = AbsoluteUrl(VscodeFileRootRaw, Base);

	if (!IsSafeUrlPath(VscodeFileRoot)) {
		return Fail(
			`${ManifestPath}: runtime.vscodeFileRoot is not a safe URL path (got ${JSON.stringify(VscodeFileRootRaw)})`,
		);
	}

	if (Mode === "bundled" && !VscodeFileRoot.startsWith(Base)) {
		return Fail(
			`${ManifestPath}: runtime.vscodeFileRoot ${VscodeFileRoot} must be under base ${Base} in bundled mode`,
		);
	}

	const OptionalUrl = (Name: string): string | undefined => {
		const Raw = RuntimeRaw[Name];

		if (Raw === undefined || Raw === null) return undefined;

		if (
			typeof Raw !== "string" ||
			Raw.length === 0 ||
			/[\s"'<>]/.test(Raw)
		) {
			return Fail(
				`${ManifestPath}: runtime.${Name} must be a non-empty URL string`,
			);
		}

		return Raw;
	};

	const Nls = OptionalUrl("nls");

	const Product = OptionalUrl("product");

	const WorkerBase = OptionalUrl("workerBase");

	const Runtime: RestBundleRuntimeDeclaration = {
		...(Nls === undefined ? {} : { nls: Nls }),

		...(Product === undefined ? {} : { product: Product }),

		vscodeFileRoot: VscodeFileRootRaw,

		...(WorkerBase === undefined ? {} : { workerBase: WorkerBase }),
	};

	const BuildId = Document["buildId"];

	if (BuildId !== undefined && typeof BuildId !== "string") {
		return Fail(`${ManifestPath}: buildId must be a string when present`);
	}

	const Profile = Document["profile"];

	if (Profile !== undefined && typeof Profile !== "string") {
		return Fail(`${ManifestPath}: profile must be a string when present`);
	}

	const Route = Document["route"];

	if (Route !== undefined && typeof Route !== "string") {
		return Fail(`${ManifestPath}: route must be a string when present`);
	}

	return {
		...(BuildId === undefined ? {} : { buildId: BuildId }),

		base: Base,

		entry: Entry,

		files: Files,

		mode: Mode as RestBundleMode,

		...(Profile === undefined ? {} : { profile: Profile }),

		...(Route === undefined ? {} : { route: Route }),

		runtime: Runtime,

		schema: RestBundleSchema,

		variant: Variant as RestBundleVariant,
	};
};
