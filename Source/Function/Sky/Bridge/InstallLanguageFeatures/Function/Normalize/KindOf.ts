/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Function/Normalize/KindOf.ts: builds a minimal `HierarchicalKind`-shaped value for paste/drop edit kinds.
 *
 * @module Bridge/InstallLanguageFeatures/Function/Normalize/KindOf
 */

import KindValueOf from "./KindValueOf.js";

/** A minimal `HierarchicalKind`-shaped value for paste/drop edit kinds. */
const KindOf = (Value: any): any => {
	const Raw = KindValueOf(Value);

	return {
		append: (...Parts: string[]) =>
			KindOf(Raw ? [Raw, ...Parts].join(".") : Parts.join(".")),

		contains: (Other: any) => {
			const OtherValue = KindValueOf(Other);

			return (
				Raw === "" ||
				OtherValue === Raw ||
				OtherValue.startsWith(`${Raw}.`)
			);
		},

		equals: (Other: any) => KindValueOf(Other) === Raw,

		intersects: (Other: any) => {
			const OtherValue = KindValueOf(Other);

			return (
				Raw === "" ||
				OtherValue === Raw ||
				OtherValue.startsWith(`${Raw}.`) ||
				Raw.startsWith(`${OtherValue}.`)
			);
		},

		value: Raw,
	};
};

export default KindOf;
