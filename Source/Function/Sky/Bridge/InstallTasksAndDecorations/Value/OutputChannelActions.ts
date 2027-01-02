/**
 * # Sky/Source/Function/Sky/Bridge/InstallTasksAndDecorations/Value/OutputChannelActions.ts: output-channel lifecycle actions relayed by the Sky bridge
 *
 * @module Bridge/InstallTasksAndDecorations/Value/OutputChannelActions
 */

/** Output-channel lifecycle actions relayed from `sky://output-channel/<Action>` to `cel:output-channel:<Action>`. */
const OutputChannelActions = [
	"create",

	"append",

	"clear",

	"show",

	"hide",

	"dispose",
];

export default OutputChannelActions;
