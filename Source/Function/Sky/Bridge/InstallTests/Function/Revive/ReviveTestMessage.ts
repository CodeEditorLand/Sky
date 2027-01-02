/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Revive/ReviveTestMessage.ts: revives one serialized `ITestMessage`
 *
 * @module Bridge/InstallTests/Function/Revive/ReviveTestMessage
 */

import ReviveURI from "./ReviveURI.js";

import ReviveLocation from "./ReviveLocation.js";

/** Revive one serialized `ITestMessage`. */
const ReviveTestMessage = (Value: any): any => {
	if (!Value || typeof Value !== "object") return null;

	const Type = typeof Value.type === "number" ? Value.type : 0;

	const Location = Value.location
		? ReviveLocation(Value.location)
		: undefined;

	if (Type === 0) {
		return {
			actual: Value.actual,

			contextValue: Value.contextValue,

			expected: Value.expected,

			location: Location,

			message: Value.message,

			stackTrace: Array.isArray(Value.stackTrace)
				? Value.stackTrace.map((Frame: any) => ({
						label: Frame?.label,

						position: Frame?.position
							? {
									column: Number(Frame.position.column ?? 1),

									lineNumber: Number(
										Frame.position.lineNumber ?? 1,
									),
								}
							: undefined,

						uri: ReviveURI(Frame?.uri),
					}))
				: undefined,

			type: 0,
		};
	}

	return {
		length: Value.length,

		location: Location,

		message: Value.message,

		offset: Value.offset,

		type: 1,
	};
};

export default ReviveTestMessage;
