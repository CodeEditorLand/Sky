/**
 * # Sky/Source/Function/SmokeTest/Auto/Diagnose/Input.ts: hands-off console probe of the active editor input target.
 *
 * @module Function/SmokeTest/AutoDiagnoseInput
 *
 * ## Contract
 *
 * - Default export `AutoDiagnoseInput() -> void`: returns unless `Disable` is set in `import.meta.env` (`"true"`, `true`, `"1"`) or `localStorage.Disable` is `"1"` or `"true"`; also returns when `document` is undefined.
 * - Logs a four-step instruction block, then runs `Tick` at 1500 ms (`initial`), at 4000 ms (`post-mount`), on capture-phase `focusin`, and on capture-phase `beforeinput` whose target is an `HTMLTextAreaElement`.
 * - `Tick` snapshots `document.activeElement` (only an `HTMLTextAreaElement` or a `DIV` qualifies) and reports only when `elementTag`, `placeholder`, `ariaLabel` or `editorGroupEmpty` differs from the previous report.
 * - Classifies by `aria-placeholder` first (`Describe what to build` or `Ask` -> `chat-input`), then `aria-label` (`Search`/`Find` -> `search-input`, `Setting` -> `settings-input`, `editor`/`not accessible` -> `file-editor`), else `untyped`.
 * - Reports four `console.info` lines under the tag `[Land/AutoDiagnose]`.
 *
 * ## Limits
 *
 * - Does not observe typing outcome; `typingExpected` is a prediction from the classification alone.
 * - Does not re-report a change in `mode`, `textareaValue` or `textareaTabindex` when the four dedup keys are unchanged.
 * - Registers permanent capture-phase `focusin` and `beforeinput` listeners with no removal path.
 * - Inspects only the focused element, and only when it is a textarea or a `DIV`; the `beforeinput` line is logged for every textarea input regardless of dedup.
 * - Does not run unless `Disable` is set, so a normal boot installs nothing.
 */

import {
	ScheduleTimeout,
	SystemClock,
} from "@codeeditorland/common/Target/Function/Clock.js";

/** One snapshot of the focused input target and its typing prediction. */
interface InputDiagnostic {

	/** Lowercase tag name of the focused element. */
	readonly elementTag: string;

	/** `aria-placeholder` of the focused element, or `null`. */
	readonly placeholder: string | null;

	/** `aria-label` of the focused element, or `null`. */
	readonly ariaLabel: string | null;

	/** Classification derived from the placeholder and label. */
	readonly mode:
		| "chat-input"
		| "file-editor"
		| "search-input"
		| "settings-input"
		| "untyped";

	/** True when an ancestor `editor-group-container` carries the `empty` class. */
	readonly editorGroupEmpty: boolean;

	/** Textarea value at snapshot time, or `""` when the target is not a textarea. */
	readonly textareaValue: string;

	/** `tabIndex` of the target, or `-1` when it is not an `HTMLElement`. */
	readonly textareaTabIndex: number;

	/** Textarea `readOnly` flag, or `false` when the target is not a textarea. */
	readonly textareaReadonly: boolean;

	/** Whether typing in this target is expected to work. */
	readonly typingExpected: boolean;

	/** Human-readable explanation printed with the report. */
	readonly hint: string;
}

/** True when `Disable` is set in `import.meta.env` or `localStorage`. */
const ResolveDisabled = (): boolean => {

	try {
		// Static dotted read so Vite's `import.meta.env.Disable` define folds.
		if (typeof import.meta.env === "object") {
			const Flag = import.meta.env.Disable;

			if (Flag === "true" || Flag === true || Flag === "1") return true;
		}
	} catch {
		/* swallow-policy: justified expected import.meta.env probe fallback */
	}

	try {
		if (typeof localStorage !== "undefined") {
			const Stored = localStorage.getItem("Disable");

			if (Stored === "1" || Stored === "true") return true;
		}
	} catch {
		/* swallow-policy: justified expected localStorage probe fallback */
	}

	return false;
};

/** Classify a focused element by its placeholder and label and predict whether typing should work. */
const ClassifyEditor = (
	El: Element | null,
): { mode: InputDiagnostic["mode"]; typingExpected: boolean; hint: string } => {

	if (!El) {
		return {
			hint: "no input target found - click into a file editor first",

			mode: "untyped",

			typingExpected: false,
		};
	}

	const Placeholder = El.getAttribute("aria-placeholder") ?? "";

	if (
		Placeholder.includes("Describe what to build") ||
		Placeholder.includes("Ask")
	) {
		return {
			hint: "this is the VS Code chat panel input. With Disable=true, Cocoon is off, so the chat backend is unavailable. Typing here is intentionally dropped at the workbench level. Open a real file (Cmd+O) to test typing.",

			mode: "chat-input",

			typingExpected: false,
		};
	}

	const AriaLabel = El.getAttribute("aria-label") ?? "";

	if (AriaLabel.includes("Search") || AriaLabel.includes("Find")) {
		return {
			hint: "search input - typing should work; if it doesn't, the bug is general",

			mode: "search-input",

			typingExpected: true,
		};
	}

	if (AriaLabel.includes("Setting")) {
		return {
			hint: "settings editor input - typing should work",

			mode: "settings-input",

			typingExpected: true,
		};
	}

	if (AriaLabel.includes("editor") || AriaLabel.includes("not accessible")) {
		return {
			hint: "regular Monaco file editor - typing SHOULD work; if it doesn't, the bug is real",

			mode: "file-editor",

			typingExpected: true,
		};
	}

	return {
		hint: "unknown input target",

		mode: "untyped",

		typingExpected: false,
	};
};

/** Snapshot the focused element; `null` when nothing suitable is focused or `document` is undefined. */
const Snapshot = (): InputDiagnostic | null => {

	if (typeof document === "undefined") return null;

	const Active = document.activeElement;

	if (!(Active instanceof Element)) return null;

	if (!(Active instanceof HTMLTextAreaElement) && Active.tagName !== "DIV") {
		return null;
	}

	// Walk up to find the editor-group-container so we can tell if it's empty.
	let Container: Element | null = Active;

	let GroupEmpty = false;

	while (Container && Container !== document.body) {
		if (Container.classList?.contains("editor-group-container")) {
			GroupEmpty = Container.classList.contains("empty");

			break;
		}

		Container = Container.parentElement;
	}

	const Class = ClassifyEditor(Active);

	const Ta = Active instanceof HTMLTextAreaElement ? Active : null;

	return {
		ariaLabel: Active.getAttribute("aria-label"),

		editorGroupEmpty: GroupEmpty,

		elementTag: Active.tagName.toLowerCase(),

		hint: Class.hint,

		mode: Class.mode,

		placeholder: Active.getAttribute("aria-placeholder"),

		textareaReadonly: Ta?.readOnly ?? false,

		textareaTabIndex: Active instanceof HTMLElement ? Active.tabIndex : -1,

		textareaValue: Ta?.value ?? "",

		typingExpected: Class.typingExpected,
	};
};

/** Log one snapshot as four `console.info` lines tagged with the trigger reason. */
const Report = (Snap: InputDiagnostic, Reason: string): void => {

	if (typeof console === "undefined") return;

	const Tag = "[Land/AutoDiagnose]";

	console.info(
		`${Tag} (${Reason}) mode=${Snap.mode} typingExpected=${Snap.typingExpected} groupEmpty=${Snap.editorGroupEmpty}`,
	);

	console.info(
		`${Tag}   tag=${Snap.elementTag} placeholder=${JSON.stringify(Snap.placeholder)} ariaLabel=${JSON.stringify(Snap.ariaLabel)}`,
	);

	console.info(
		`${Tag}   textarea: value=${JSON.stringify(Snap.textareaValue)} tabindex=${Snap.textareaTabIndex} readonly=${Snap.textareaReadonly}`,
	);

	console.info(`${Tag}   ↳ ${Snap.hint}`);
};

/** Install the auto-diagnose probe when `Disable` is set; no-op otherwise. */
export default (): void => {

	if (!ResolveDisabled()) return;

	if (typeof document === "undefined") return;

	const Tag = "[Land/AutoDiagnose]";

	console.info(
		`${Tag} active. Will report on every focus change. To test typing in a real file:`,
	);

	console.info(
		`${Tag}   1. Press Cmd+O (or use the menu) to open a file picker`,
	);

	console.info(`${Tag}   2. Pick a .md / .ts / .json file (NOT a folder)`);

	console.info(
		`${Tag}   3. Click in its content area where the cursor blinks`,
	);

	console.info(
		`${Tag}   4. Type - this report will fire and tell you if typing should work`,
	);

	let Last: InputDiagnostic | null = null;

	const Tick = (Reason: string) => {
		const Snap = Snapshot();

		if (!Snap) return;

		// De-dup: only re-report when the active element actually changed.
		if (
			Last &&
			Last.elementTag === Snap.elementTag &&
			Last.placeholder === Snap.placeholder &&
			Last.ariaLabel === Snap.ariaLabel &&
			Last.editorGroupEmpty === Snap.editorGroupEmpty
		) {
			return;
		}

		Last = Snap;

		Report(Snap, Reason);
	};

	// Initial report after the workbench had a chance to focus something.
	ScheduleTimeout(SystemClock, () => Tick("initial"), 1500);

	ScheduleTimeout(SystemClock, () => Tick("post-mount"), 4000);

	// Focus changes.
	document.addEventListener("focusin", () => Tick("focusin"), true);

	// Input lands on Monaco's textarea.
	document.addEventListener(
		"beforeinput",

		(e) => {
			if (!(e.target instanceof HTMLTextAreaElement)) return;

			Tick("beforeinput");

			console.info(
				`${Tag}   beforeinput data=${JSON.stringify((e as InputEvent).data)} → if typingExpected=true above and value stays "" 1s after, Monaco's onType chain is broken`,
			);
		},

		true,
	);
};
