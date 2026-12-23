/**
 * # Sky/Source/Function/RestBundle.ts: build-time reader and verifier for the Rest workbench bundle manifest.
 *
 * @module Sky/RestBundle
 *
 * ## Contract
 *
 * - `ReadRestBundle(Env?) -> RestBundleState | null`: returns `null` when
 *   `LAND_REST_BUNDLE_MANIFEST` is unset (modules mode); otherwise reads,
 *   parses and validates the manifest and returns `{ Manifest, Runtime,
 *   ManifestPath }`. A missing/unreadable/invalid manifest throws with a
 *   `[Sky/RestBundle]` message; there is no silent fallback to modules mode.
 * - `ValidateRestBundleManifest(Value, Path) -> RestBundleManifest`: requires
 *   `schema === "land.rest.bundle.v1"`, `mode` in `bundled|modules`, `variant`
 *   in `electron|browser|sessions|workbench`, an absolute `base` ending in
 *   `/`, a relative `entry` without `..`, a `files` array of relative
 *   `path`/`kind`/`bytes`/lowercase-hex `sha256` rows, and `runtime.
 *   vscodeFileRoot`; in `bundled` mode `files` must be non-empty, `entry` must
 *   be listed, and `vscodeFileRoot` must be under `base` (the bundle mount;
 *   Rest emits the normalised request base as the root).
 * - `RestBundleRuntime(Manifest, Path) -> RestBundleRuntimeInfo`: in `bundled`
 *   mode Sky mounts the copied files at `/RestBundle/<variant>/` and rebases
 *   every runtime URL that was under `manifest.base` to that mount; in
 *   `modules` mode the manifest URLs are used unchanged.
 * - `CopyRestBundle(State, TargetDir) -> void`: verifies every declared file
 *   (exists, `bytes`, `sha256`) and writes it to
 *   `<TargetDir>/RestBundle/<variant>/<path>`; throws on any mismatch. A no-op
 *   in `modules` mode.
 * - `MUST` be build-time only: it imports `node:fs`, `node:crypto` and
 *   `node:path` and is never imported by client-side scripts.
 *
 * ## Limits
 *
 * - Does not verify that the workbench makes no undeclared requests at
 *   runtime; only the manifest rows are checked.
 * - Does not cache across processes; one build process reads the manifest
 *   once per manifest path.
 */

import { createHash } from "node:crypto";

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

import { dirname, isAbsolute, join, resolve } from "node:path";

/** Exact manifest schema string. */
export const RestBundleSchema = "land.rest.bundle.v1";

/** Workbench variants Sky knows how to mount. */
export const RestBundleVariants = [
	"electron",

	"browser",

	"sessions",

	"workbench",
] as const;

/** One workbench variant name. */
export type RestBundleVariant = (typeof RestBundleVariants)[number];

/** Manifest serving modes. */
export const RestBundleModes = ["bundled", "modules"] as const;

/** One manifest serving mode. */
export type RestBundleMode = (typeof RestBundleModes)[number];

/** One declared bundle file row. */
export interface RestBundleFile {
	/** Path relative to the bundle directory, `/`-separated. */
	readonly path: string;

	/** One of `entry`, `chunk`, `css`, `worker`, `wasm`, `nls`, `product`, `asset`, `sourcemap`. */
	readonly kind: string;

	/** Byte length of the file. */
	readonly bytes: number;

	/** Lowercase hex sha256 of the file bytes. */
	readonly sha256: string;
}

/** Runtime URL declarations in the manifest. */
export interface RestBundleRuntimeDeclaration {
	/** Base URL for the workbench's computed imports; the bundle mount under `base` in bundled mode. */
	readonly vscodeFileRoot: string;

	/** Worker runtime base (`/Worker.js`). */
	readonly workerBase?: string;

	/** NLS runtime asset URL. */
	readonly nls?: string;

	/** Product descriptor URL. */
	readonly product?: string;
}

/** Parsed and validated manifest document. */
export interface RestBundleManifest {
	/** `land.rest.bundle.v1`. */
	readonly schema: string;

	/** Stable bundle build identifier when the producer supplies one. */
	readonly buildId?: string;

	/** Build profile name when the producer supplies one. */
	readonly profile?: string;

	/** Route name when the producer supplies one. */
	readonly route?: string;

	/** Workbench variant. */
	readonly variant: RestBundleVariant;

	/** Serving mode. */
	readonly mode: RestBundleMode;

	/** Declared URL base of the bundle. */
	readonly base: string;

	/** Entry chunk path relative to `base`. */
	readonly entry: string;

	/** Every runtime file. */
	readonly files: readonly RestBundleFile[];

	/** Runtime URL declarations. */
	readonly runtime: RestBundleRuntimeDeclaration;
}

/** Resolved build-time and runtime facts for one manifest. */
export interface RestBundleRuntimeInfo {
	/** Directory the manifest's files live in. */
	readonly Directory: string;

	/** Absolute path of the manifest file. */
	readonly ManifestPath: string;

	/** Validated manifest. */
	readonly Manifest: RestBundleManifest;

	/** Workbench variant. */
	readonly Variant: RestBundleVariant;

	/** Serving mode. */
	readonly Mode: RestBundleMode;

	/** URL base the workbench entry is loaded from (`/RestBundle/<variant>/` in bundled mode). */
	readonly Base: string;

	/** Entry chunk path relative to `Base`. */
	readonly Entry: string;

	/** Absolute URL path of the entry chunk (`Base + Entry`). */
	readonly EntryUrl: string;

	/** `_VSCODE_FILE_ROOT` value (ends in `/`). */
	readonly VscodeFileRoot: string;

	/** NLS runtime URL when declared. */
	readonly Nls: string | undefined;

	/** Product descriptor URL when declared. */
	readonly Product: string | undefined;

	/** Worker runtime base when declared. */
	readonly WorkerBase: string | undefined;
}

/** Validated manifest plus its resolved runtime facts. */
export interface RestBundleState {
	/** Validated manifest. */
	readonly Manifest: RestBundleManifest;

	/** Resolved runtime URLs. */
	readonly Runtime: RestBundleRuntimeInfo;

	/** Absolute path of the manifest file. */
	readonly ManifestPath: string;
}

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

/** Throw one prefixed manifest error. */
const Fail = (Message: string): never => {
	throw new Error(`[Sky/RestBundle] ${Message}`);
};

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

/** Resolve a manifest URL against `base`; absolute values are kept. */
const AbsoluteUrl = (Value: string, Base: string): string =>
	Value.startsWith("/") ? Value : `${Base}${Value.replace(/^\.\//, "")}`;

/** Validate the manifest document and return its typed form. */
export function ValidateRestBundleManifest(
	Value: unknown,

	ManifestPath: string,
): RestBundleManifest {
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
}

/**
 * Read the manifest path from the environment, or `null` when unset. A
 * relative path is tried against the current directory first (Sky's package
 * root under `pnpm exec astro build`) and then against the Land root
 * (`../../`), because Maintain may pass either spelling.
 */
export function RestBundleManifestPath(
	Env: Readonly<Record<string, string | undefined>> = process.env,
): string | null {
	const Raw = (Env["LAND_REST_BUNDLE_MANIFEST"] ?? "").trim();

	if (Raw.length === 0) return null;

	const Candidates = [resolve(Raw)];

	if (!isAbsolute(Raw)) {
		Candidates.push(resolve(process.cwd(), "..", "..", Raw));
	}

	for (const Candidate of Candidates) {
		if (existsSync(Candidate)) return Candidate;
	}

	return Candidates[0]!;
}

/** Read and validate the manifest; returns `null` in modules mode (env unset). */
export function ReadRestBundleManifest(
	Env: Readonly<Record<string, string | undefined>> = process.env,
): RestBundleManifest | null {
	const ManifestPath = RestBundleManifestPath(Env);

	if (ManifestPath === null) return null;

	let Text: string;

	try {
		Text = readFileSync(ManifestPath, "utf8");
	} catch (Cause) {
		return Fail(`cannot read manifest ${ManifestPath}: ${String(Cause)}`);
	}

	let Parsed: unknown;

	try {
		Parsed = JSON.parse(Text);
	} catch (Cause) {
		return Fail(`cannot parse manifest ${ManifestPath}: ${String(Cause)}`);
	}

	return ValidateRestBundleManifest(Parsed, ManifestPath);
}

/** Resolve the runtime URLs for a validated manifest. */
export function RestBundleRuntime(
	Manifest: RestBundleManifest,

	ManifestPath: string,
): RestBundleRuntimeInfo {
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
}

let CachedPath: string | null | undefined;

let CachedState: RestBundleState | null = null;

/**
 * Read the manifest once per path and return the validated state, or `null`
 * when `LAND_REST_BUNDLE_MANIFEST` is unset.
 */
export function ReadRestBundle(
	Env: Readonly<Record<string, string | undefined>> = process.env,
): RestBundleState | null {
	const ManifestPath = RestBundleManifestPath(Env);

	if (ManifestPath === null) {
		CachedPath = null;

		CachedState = null;

		return null;
	}

	if (CachedPath === ManifestPath && CachedState !== null) {
		return CachedState;
	}

	const Manifest = ReadRestBundleManifest(Env);

	if (Manifest === null) return null;

	const State: RestBundleState = {
		Manifest,

		ManifestPath,

		Runtime: RestBundleRuntime(Manifest, ManifestPath),
	};

	CachedPath = ManifestPath;

	CachedState = State;

	return State;
}

/**
 * Verify every manifest row (existence, byte length, sha256) and copy it to
 * `<TargetDir>/RestBundle/<variant>/<path>`. Throws on any mismatch.
 */
export function CopyRestBundle(
	State: RestBundleState,

	TargetDir: string,
): void {
	const { Manifest, ManifestPath } = State;

	if (Manifest.mode !== "bundled") return;

	const SourceDir = dirname(resolve(ManifestPath));

	const DestDir = join(TargetDir, "RestBundle", Manifest.variant);

	for (const File of Manifest.files) {
		const Segments = File.path.split("/");

		const Source = join(SourceDir, ...Segments);

		const Destination = join(DestDir, ...Segments);

		let Data: Buffer;

		try {
			Data = readFileSync(Source);
		} catch (Cause) {
			return Fail(
				`manifest file missing: ${File.path} (${Source}): ${String(Cause)}`,
			);
		}

		if (Data.byteLength !== File.bytes) {
			return Fail(
				`manifest file ${File.path}: expected ${File.bytes} bytes, found ${Data.byteLength}`,
			);
		}

		const Digest = createHash("sha256").update(Data).digest("hex");

		if (Digest !== File.sha256) {
			return Fail(
				`manifest file ${File.path}: sha256 mismatch (expected ${File.sha256}, found ${Digest})`,
			);
		}

		mkdirSync(dirname(Destination), { recursive: true });

		writeFileSync(Destination, Data);
	}
}
