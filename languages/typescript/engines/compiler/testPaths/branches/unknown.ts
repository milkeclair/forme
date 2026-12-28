import type { PathGuard } from "../../../../../../tooling/policies/subject";

export const unknown: PathGuard = {
	slot: 0,
	op: "?",
	value: "?",
	truth: true,
	domain: "unknown",
};
