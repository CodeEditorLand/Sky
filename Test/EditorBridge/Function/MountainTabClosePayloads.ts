/**
 * # Sky/Test/EditorBridge/Function/MountainTabClosePayloads.ts: test body for the Mountain tab-close payload refusal contract.
 *
 * @module Test/EditorBridge/Function/MountainTabClosePayloads
 */

import { expect } from "vitest";

import MainThreadEditors from "../Value/MainThreadEditors.js";

/**
 * Assert Mountain's MainThreadEditors emits no tab-close payloads the installer
 * reads: the generated MainThread ownership gate refused the editor/tab/inset
 * wire methods (the stock renderer owns the tab close flow), so none of the
 * close-channel or payload-shape markers may reappear. Sky's inbound close
 * listeners are covered behaviorally by CloseRequestedTabs.
 */
export default (): void => {
	for (const Token of [
		'"sky://editor/tab-close"',

		'"sky://editor/tab-group-close"',

		'"tabIDs": Requested',

		'"tabs": CloseEntries',

		'"groupIDs": Requested',

		'"groups": CloseGroups',

		'"preserveFocus": PreserveFocus',
	]) {
		expect(MainThreadEditors, Token).not.toContain(Token);
	}
};
