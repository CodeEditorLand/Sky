/**
 * # Sky/Source/Function/Sky/Bridge/StructuredError.ts: normalizes bridge failures into serializable structured outcomes.
 *
 * @module Bridge/StructuredError
 *
 * ## Contract
 *
 * - `NormalizeBridgeError(Error, FallbackMethod?) -> StructuredBridgeError`
 *   keeps the fields a caller can act on instead of reducing every failure to
 *   `null`/`undefined`: `name`, `message`, optional `code`, `detail`, `method`,
 *   decoded `data`, and the parsed `coverage` report for Mountain's structured
 *   `IPC coverage unavailable: ...` rejection.
 * - Recognizes Wind's `RendererRPCError` (`Code`/`Message`/`DataJSON`/`Detail`/
 *   `Method`) and `CoverageUnavailableError` (`_tag`/`Route`/`Requested`/
 *   `FellBack`/`Reason`/`Confidence`/`Channel`/`Claim`/`GeneratedGap`/`Priority`/
 *   `Flags`/`GapTotal`), plain `Error`s, and raw rejection strings.
 * - `IsStructuredBridgeError(Value) -> boolean` guards a value already
 *   normalized so re-reporting it is idempotent.
 *
 * ## Limits
 *
 * - Pure projection only: it never wraps, mutates or replaces the original
 *   error, so `throw`/rejection semantics stay with the caller.
 * - `data` is included verbatim when it came from `RendererRPCError.DataJSON`;
 *   arbitrary non-JSON payloads are not serialized further.
 */

import {
	CreateContainer,
	ToContainerCount,
} from "@codeeditorland/common/Target/Function/Container.js";

import type {
	Container,
	ContainerCount,
	Kind,
	NoFacets,
} from "@codeeditorland/common/Target/Function/Container.js";

/** Typed body of one parsed structured coverage report Container row. */
export interface StructuredCoverageReportBody {
	readonly Method: string;

	readonly Route: string;

	readonly Requested: string;

	readonly FellBack: boolean;

	readonly Reason: string;

	readonly Confidence: string;

	readonly Channel: string;

	readonly Claim: string;

	readonly GeneratedGap: string;

	readonly Priority: string;

	readonly Flags: ContainerCount;

	readonly GapTotal: ContainerCount;
}

export interface StructuredCoverageReportKind extends Kind {
	readonly Body: StructuredCoverageReportBody;

	readonly Name: "StructuredCoverageReport";

	readonly Facets: NoFacets;
}

/** Parsed fields of Mountain's structured `IPC coverage unavailable` rejection. */
export type StructuredCoverageReport = Container<StructuredCoverageReportKind>;

const CreateStructuredCoverageReport = (
	Body: StructuredCoverageReportBody,
): StructuredCoverageReport =>
	CreateContainer<StructuredCoverageReportKind>(
		`StructuredCoverageReport:${Body.Method}:${Body.Route}`,

		Body,
	);

/** Serializable outcome for a failed bridge operation. */
export interface StructuredBridgeError {
	readonly name: string;

	readonly message: string;

	readonly code?: number | string;

	readonly detail?: string;

	readonly method?: string;

	readonly data?: unknown;

	readonly coverage?: StructuredCoverageReport;
}

/** Read one unknown value as a property bag without throwing on primitives. */
const AsRecord = (Value: unknown): Record<string, any> | undefined =>
	Value !== null && typeof Value === "object"
		? (Value as Record<string, any>)
		: undefined;

/** Parse Mountain's structured coverage-gap rejection text. */
const ParseCoverage = (Message: string): StructuredCoverageReport | null => {
	const Match =
		/^IPC coverage unavailable: method='(?<Method>.*?)' route=(?<Route>\S+) requested=(?<Requested>\S+) fell_back=(?<FellBack>true|false) reason='(?<Reason>.*)' confidence=(?<Confidence>\S+) channel=(?<Channel>\S+) claim=(?<Claim>\S+) generated_gap=(?<GeneratedGap>\S+) priority=(?<Priority>\S+) flags=0x(?<Flags>[0-9A-Fa-f]+) gap_total=(?<GapTotal>\d+)$/.exec(
			Message,
		);

	if (!Match?.groups) return null;

	const Groups = Match.groups;

	return CreateStructuredCoverageReport({
		Channel: Groups["Channel"] ?? "",

		Claim: Groups["Claim"] ?? "",

		Confidence: Groups["Confidence"] ?? "",

		FellBack: Groups["FellBack"] === "true",

		Flags: ToContainerCount(Number.parseInt(Groups["Flags"] ?? "0", 16)),

		GapTotal: ToContainerCount(Number.parseInt(Groups["GapTotal"] ?? "0", 10)),

		GeneratedGap: Groups["GeneratedGap"] ?? "",

		Method: Groups["Method"] ?? "",

		Priority: Groups["Priority"] ?? "",

		Reason: Groups["Reason"] ?? "",

		Requested: Groups["Requested"] ?? "",

		Route: Groups["Route"] ?? "",
	});
};

/** Read a coverage report carried as typed fields on `CoverageUnavailableError`. */
const CoverageFieldsOf = (
	Record: Record<string, any>,
): StructuredCoverageReport | null => {
	if (
		typeof Record["Route"] !== "string" ||
		typeof Record["GapTotal"] !== "number"
	) {
		return null;
	}

	return CreateStructuredCoverageReport({
		Channel: typeof Record["Channel"] === "string" ? Record["Channel"] : "",

		Claim: typeof Record["Claim"] === "string" ? Record["Claim"] : "",

		Confidence:
			typeof Record["Confidence"] === "string"
				? Record["Confidence"]
				: "",

		FellBack: Record["FellBack"] === true,

		Flags: ToContainerCount(
			typeof Record["Flags"] === "number" ? Record["Flags"] : 0,
		),

		GapTotal: ToContainerCount(Record["GapTotal"]),

		GeneratedGap:
			typeof Record["GeneratedGap"] === "string"
				? Record["GeneratedGap"]
				: "",

		Method: typeof Record["Method"] === "string" ? Record["Method"] : "",

		Priority:
			typeof Record["Priority"] === "string" ? Record["Priority"] : "",

		Reason: typeof Record["Reason"] === "string" ? Record["Reason"] : "",

		Requested:
			typeof Record["Requested"] === "string" ? Record["Requested"] : "",

		Route: Record["Route"],
	});
};

/** Whether `Value` already has the normalized structured-error shape. */
export const IsStructuredBridgeError = (
	Value: unknown,
): Value is StructuredBridgeError => {
	const Record = AsRecord(Value);

	return (
		Record !== undefined &&
		!(Value instanceof globalThis.Error) &&
		Object.prototype.hasOwnProperty.call(Record, "name") &&
		Object.prototype.hasOwnProperty.call(Record, "message") &&
		typeof Record["name"] === "string" &&
		typeof Record["message"] === "string"
	);
};

/**
 * Project any bridge failure into the serializable outcome consumers can
 * inspect. The original error object is never mutated or replaced.
 */
export default function NormalizeBridgeError(
	Error: unknown,

	FallbackMethod?: string,
): StructuredBridgeError {
	if (IsStructuredBridgeError(Error)) return Error;

	const Record = AsRecord(Error);

	const Name =
		typeof Record?.["name"] === "string" && Record["name"].length > 0
			? Record["name"]
			: typeof Record?.["_tag"] === "string"
				? Record["_tag"]
				: "Error";

	const RawMessage =
		typeof Record?.["Message"] === "string"
			? Record["Message"]
			: typeof Record?.["message"] === "string"
				? Record["message"]
				: typeof Error === "string"
					? Error
					: Error === undefined || Error === null
						? "Unknown bridge error"
						: String(Error);

	const Code =
		typeof Record?.["Code"] === "number" ||
		typeof Record?.["Code"] === "string"
			? Record["Code"]
			: typeof Record?.["code"] === "number" ||
				  typeof Record?.["code"] === "string"
				? Record["code"]
				: undefined;

	const Detail =
		typeof Record?.["Detail"] === "string"
			? Record["Detail"]
			: typeof Record?.["detail"] === "string"
				? Record["detail"]
				: undefined;

	const Method =
		typeof Record?.["Method"] === "string"
			? Record["Method"]
			: typeof Record?.["method"] === "string"
				? Record["method"]
				: FallbackMethod;

	const Data =
		Record?.["DataJSON"] !== undefined
			? Record["DataJSON"]
			: Record?.["data"];

	const Coverage =
		Record !== undefined
			? (CoverageFieldsOf(Record) ??
				(Record["_tag"] === "CoverageUnavailableError" ||
				Record["name"] === "CoverageUnavailableError"
					? ParseCoverage(RawMessage)
					: null) ??
				ParseCoverage(RawMessage))
			: ParseCoverage(RawMessage);

	return {
		...(Code !== undefined ? { code: Code } : {}),

		...(Coverage !== null ? { coverage: Coverage } : {}),

		...(Data !== undefined ? { data: Data } : {}),

		...(Detail !== undefined ? { detail: Detail } : {}),

		...(Method !== undefined ? { method: Method } : {}),

		message: RawMessage,

		name: Name,
	};
}
