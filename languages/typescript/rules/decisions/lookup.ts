export const lookup = {
	allowedFields: [true, true, true, true, true],
	allowedParents: [true, true, true],
	aroundControl: [
		"plain/control",
		"control/plain",
		"control/control",
		"control/returning",
		"returning/control",
	],
	beforeReturn: ["plain/returning", "control/returning", "returning/returning"],
};
