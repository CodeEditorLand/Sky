/**
 * # Sky/Test/EditorBridge/Function/MountainShowTextDocumentNormalization.ts: test body for Mountain showTextDocument normalization mirroring.
 *
 * @module Test/EditorBridge/Function/MountainShowTextDocumentNormalization
 */

import { expect } from "vitest";

import WindowUI from "../Value/WindowUI.js";

/** Assert Mountain mirrors the showTextDocument normalization. */
export default (): void => {
	for (const Marker of [
		"pub fn Fn(Position: i64) -> Option<i64> {",

		"Some(Position + 1)",

		"Some(-2)",

		"pub fn Fn(Parameters: &Value) -> Value {",

		'"preserveFocus": Options',

		'"uri": URI,',

		'"viewColumn": ViewColumn,',

		'Payload["selection"] = Selection;',

		'Payload["pinned"] = serde_json::Value::Bool(Pinned);',

		'"sky://window/showTextDocument"',

		"SendUserInterfaceRequest::Fn(",
	]) {
		expect(WindowUI, Marker).toContain(Marker);
	}
};
