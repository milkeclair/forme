import type { ReviewReport } from "../../../tooling/policies/evaluate";
import { evaluate } from "../../../tooling/policies/evaluate";
import type { Fact } from "../../../tooling/policies/subject";
import type { Review, Surface } from "../../../tooling/policies/surface";
import type { load } from "../config/load";
import { invoke } from "./invoke";

interface Analysis {
	surface: Surface;
	facts: (Fact["subject"] & { file: string; insert?: number; id: number })[];
}

export const analyze = (
	cwd: string,
	settings: Pick<ReturnType<typeof load>, "options" | "levels"> & {
		review?: Omit<Review, "surface">;
		record?: (items: ReviewReport) => void;
	},
) => {
	const output = invoke(cwd, { input: settings.options });
	const { facts, surface }: Analysis = JSON.parse(output);

	const located = (facts ?? []).map(({ file, insert, ...subject }) => ({
		file,
		insert,
		subject,
	}));

	const outputs = settings.options.generated;

	return evaluate(located, {
		outputs,
		review: settings.review ? { ...settings.review, surface } : undefined,
		record: settings.record,
	}).filter(({ rule }) => settings.levels.get(rule) !== "off");
};
