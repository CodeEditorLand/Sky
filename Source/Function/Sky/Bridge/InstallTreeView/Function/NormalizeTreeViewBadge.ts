/**
 * # Sky/Source/Function/Sky/Bridge/InstallTreeView/Function/NormalizeTreeViewBadge.ts: normalises a wire badge.
 *
 * @module Bridge/InstallTreeView/Function/NormalizeTreeViewBadge
 */

/** Normalise a wire badge into the workbench's `{ value, tooltip }` shape. */
export default (
	Raw: unknown,
): { value: number; tooltip?: string } | undefined => {

	if (Raw === null || Raw === undefined) return undefined;

	if (typeof Raw === "number")

		return Number.isFinite(Raw) ? { value: Raw } : undefined;

	if (typeof Raw === "string") {
		const Numeric = Number(Raw);

		return Raw.trim() !== "" && Number.isFinite(Numeric)

			? { value: Numeric }

			: undefined;
	}

	if (typeof Raw === "object") {
		const Wire = Raw as { value?: unknown; tooltip?: unknown };

		const Value = Number(Wire.value ?? 0);

		if (!Number.isFinite(Value)) return undefined;

		return typeof Wire.tooltip === "string"
			? { tooltip: Wire.tooltip, value: Value }

			: { value: Value };
	}

	return undefined;
};
