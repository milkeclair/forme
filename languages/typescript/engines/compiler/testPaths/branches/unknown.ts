import type { PathGuard } from "../../../../../../tooling/policies/subject";

export interface Guard {
	operand: Pick<PathGuard, "slot" | "domain" | "property">;
	op: string;
	value: string;
	truth: boolean;
}

export const unknown: Guard = {
	operand: { slot: 0, domain: "unknown" },
	op: "?",
	value: "?",
	truth: true,
};
