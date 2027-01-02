/**
 * # Sky/Source/Function/Sky/Bridge/InstallTasksAndDecorations/Function/Decoration/DecodeDecoration.ts: decodes one `[propagate, tooltip, badge, color]` decoration reply.
 *
 * @module Bridge/InstallTasksAndDecorations/Function/Decoration/DecodeDecoration
 */

/** Decode one `[propagate, tooltip, badge, color]` reply into a workbench decoration. */
const DecodeDecoration = (Entry: any): any => {
	if (!Array.isArray(Entry)) return undefined;

	const [Propagate, Tooltip, Badge, Color] = Entry;

	const Decoration: any = {
		bubble: Propagate ?? false,

		weight: 10,
	};

	if (Tooltip !== undefined && Tooltip !== null) {
		Decoration.tooltip =
			typeof Tooltip === "string"
				? Tooltip
				: (Tooltip?.value ?? undefined);
	}

	if (Badge !== undefined && Badge !== null) {
		Decoration.letter = Badge;
	}

	const ColorID = typeof Color === "string" ? Color : Color?.id;

	if (typeof ColorID === "string" && ColorID.length > 0) {
		Decoration.color = ColorID;
	}

	return Decoration;
};

export default DecodeDecoration;
