/**
 * # Sky/Test/StructuredError.test.ts: structured bridge error projection.
 *
 * @module Test/StructuredError
 *
 * ## Contract
 *
 * - `NormalizeBridgeError` keeps Wind's `RendererRPCError` fields (`Code`,
 *   `Message`, `DataJSON`, `Detail`, `Method`) and `CoverageUnavailableError`
 *   report fields as a serializable outcome.
 * - A raw `IPC coverage unavailable: ...` rejection string is parsed into the
 *   same `coverage` shape.
 * - Plain errors and non-Error rejections still yield `name` and `message`,
 *   and re-normalizing an already structured value is idempotent.
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - Pure projection tests; no bridge transport is exercised here.
 */

import { describe, expect, it } from "vitest";

import NormalizeBridgeError, {
	IsStructuredBridgeError,
} from "../Source/Function/Sky/Bridge/StructuredError.js";

describe("Sky structured bridge errors", () => {
	it("projects a Wind RendererRPCError without losing its structured fields", () => {
		expect(
			NormalizeBridgeError(
				Object.assign(new Error("Renderer:Remote:-32000:gap"), {
					Code: -32000,

					DataJSON: {
						detail: "no provider",
						method: "ExtHostComments$toggleReaction",
					},

					Detail: "no provider",

					Message: "gap",

					Method: "ExtHostComments$toggleReaction",

					name: "RendererRPCError",
				}),
			),
		).toEqual({
			code: -32000,

			data: {
				detail: "no provider",

				method: "ExtHostComments$toggleReaction",
			},

			detail: "no provider",

			message: "gap",

			method: "ExtHostComments$toggleReaction",

			name: "RendererRPCError",
		});
	});

	it("projects a typed CoverageUnavailableError report", () => {
		expect(
			NormalizeBridgeError(
				Object.assign(new Error("coverage gap"), {
					Channel: "known:ExtHostComments",

					Claim: "Comments",

					Confidence: "Exact",

					FellBack: true,

					Flags: 1,

					GapTotal: 2,

					GeneratedGap: "none",

					Method: "cocoon:request",

					Priority: "Normal",

					Reason: "missing capability",

					Requested: "Native",

					Route: "Unavailable",

					_tag: "CoverageUnavailableError",

					name: "CoverageUnavailableError",
				}),
			),
		).toMatchObject({
			coverage: {
				Body: {
					Channel: "known:ExtHostComments",

					Claim: "Comments",

					Confidence: "Exact",

					FellBack: true,

					Flags: 1,

					GapTotal: 2,

					GeneratedGap: "none",

					Method: "cocoon:request",

					Priority: "Normal",

					Reason: "missing capability",

					Requested: "Native",

					Route: "Unavailable",
				},
			},

			message: "coverage gap",

			name: "CoverageUnavailableError",
		});
	});

	it("parses a raw coverage-unavailable rejection string", () => {
		expect(
			NormalizeBridgeError(
				"IPC coverage unavailable: method='file:stat' route=Unavailable requested=Native fell_back=true reason='missing capability' confidence=Exact channel=known:file claim=FileSystem generated_gap=none priority=Normal flags=0x1 gap_total=2",
			),
		).toMatchObject({
			coverage: {
				Body: {
					Channel: "known:file",

					Claim: "FileSystem",

					Confidence: "Exact",

					FellBack: true,

					Flags: 1,

					GapTotal: 2,

					GeneratedGap: "none",

					Method: "file:stat",

					Priority: "Normal",

					Reason: "missing capability",

					Requested: "Native",

					Route: "Unavailable",
				},

				NoticeID: "StructuredCoverageReport:file:stat:Unavailable",
			},

			message:
				"IPC coverage unavailable: method='file:stat' route=Unavailable requested=Native fell_back=true reason='missing capability' confidence=Exact channel=known:file claim=FileSystem generated_gap=none priority=Normal flags=0x1 gap_total=2",

			name: "Error",
		});
	});

	it("normalizes plain errors and strings, and is idempotent", () => {
		const Plain = NormalizeBridgeError(
			new Error("provider unavailable"),

			"ExtHostComments$provideCommentingRanges",
		);

		expect(Plain).toEqual({
			message: "provider unavailable",

			method: "ExtHostComments$provideCommentingRanges",

			name: "Error",
		});

		expect(IsStructuredBridgeError(Plain)).toBe(true);

		expect(NormalizeBridgeError(Plain)).toBe(Plain);

		expect(NormalizeBridgeError("boom")).toEqual({
			message: "boom",

			name: "Error",
		});

		expect(NormalizeBridgeError(undefined)).toEqual({
			message: "Unknown bridge error",

			name: "Error",
		});
	});
});
