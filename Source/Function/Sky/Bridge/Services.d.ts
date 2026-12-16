// Shared service-bag and UI-request shapes for the Sky bridge modules.
//
// One global declaration so every `Install*.ts` file reads the same
// `__CEL_SERVICES__` bag without each redeclaring it.

interface CelServicesProbe {
	Notification?: { notify?: (Options: unknown) => void };

	QuickInput?: {
		createInputBox?: () => InputBoxLike;

		createQuickPick?: () => QuickPickLike;
	};

	Progress?: {
		withProgress?: (
			Options: { location: number; title: string; cancellable?: boolean },
			Task: (Report: {
				report(Value: { message?: string; increment?: number }): void;
			}) => Promise<void>,
			OnCancel?: () => void,
		) => unknown;
	};

	Terminal?: {
		onDidChangeActiveInstance?: (
			Callback: (
				Instance: { instanceId?: number } | undefined,
			) => void,
		) => unknown;
	};
}

interface InputBoxLike {
	placeholder?: string;

	prompt?: string;

	value?: string;

	password?: boolean;

	title?: string;

	step?: number;

	totalSteps?: number;

	ignoreFocusOut?: boolean;

	dispose: () => void;

	onDidAccept: (Callback: () => void) => void;

	onDidHide: (Callback: () => void) => void;

	show: () => void;
}

interface QuickPickItemLike {
	label: string;

	description?: unknown;

	detail?: unknown;

	picked?: boolean;

	alwaysShow?: boolean;
}

interface QuickPickLike {
	placeholder?: string;

	title?: string;

	step?: number;

	totalSteps?: number;

	matchOnDescription?: boolean;

	matchOnDetail?: boolean;

	canSelectMany?: boolean;

	ignoreFocusOut?: boolean;

	items: QuickPickItemLike[];

	selectedItems: QuickPickItemLike[];

	dispose: () => void;

	onDidAccept: (Callback: () => void) => void;

	onDidHide: (Callback: () => void) => void;

	show: () => void;
}

interface InputBoxOptions {
	Prompt?: string;

	PlaceHolder?: string;

	prompt?: string;

	placeHolder?: string;

	Value?: string;

	value?: string;

	Password?: boolean;

	password?: boolean;

	Title?: string;

	title?: string;

	Step?: number;

	step?: number;

	TotalSteps?: number;

	totalSteps?: number;

	IgnoreFocusOut?: boolean;

	ignoreFocusOut?: boolean;
}

interface QuickPickOptions {
	PlaceHolder?: string;

	placeHolder?: string;

	Placeholder?: string;

	Title?: string;

	title?: string;

	Step?: number;

	step?: number;

	TotalSteps?: number;

	totalSteps?: number;

	MatchOnDescription?: boolean;

	matchOnDescription?: boolean;

	MatchOnDetail?: boolean;

	matchOnDetail?: boolean;

	CanPickMany?: boolean;

	canPickMany?: boolean;

	IgnoreFocusOut?: boolean;

	ignoreFocusOut?: boolean;
}

interface MessageActionPayload {
	Message?: string;

	message?: string;

	Severity?: string;

	severity?: string;

	Actions?: Array<{ title: string }>;

	actions?: Array<{ title: string }>;
}

interface ShowMessageRequest {
	RequestIdentifier?: string;

	Payload?: {
		Severity?: string;

		severity?: string;

		Message?: string;

		message?: string;

		Options?: MessageActionPayload;

		options?: MessageActionPayload;
	};

	severity?: string;

	message?: string;

	actions?: string[];
}

declare var __CEL_SERVICES__: CelServicesProbe | undefined;
