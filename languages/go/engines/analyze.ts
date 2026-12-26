import { spawnSync } from "node:child_process";
import type { ReviewReport } from "../../../tooling/policies/evaluate";
import { evaluate } from "../../../tooling/policies/evaluate";
import type { Fact } from "../../../tooling/policies/subject";
import type { Review, Surface } from "../../../tooling/policies/surface";
import type { load } from "../config/load";
import { invoke } from "./invoke";

interface Analysis {
	surface: Surface;
	facts: (Fact["subject"] & { file: string; line?: number; id: number })[];
}

const tidy = (cwd: string): Fact => {
	const result = spawnSync("go", ["mod", "tidy", "-diff"], {
		cwd,
		encoding: "utf8",
	});

	if (
		result.error ||
		result.status === null ||
		(result.status !== 0 && !result.stdout)
	) {
		throw result.error ?? Error(result.stderr);
	}

	return {
		file: "go.mod",
		subject: { kind: "moduleDiff", status: result.status, diff: result.stdout },
	};
};

export const analyze = (
	cwd: string,
	settings: Pick<ReturnType<typeof load>, "options" | "levels"> & {
		review?: Omit<Review, "surface">;
		record?: (items: ReviewReport) => void;
	},
) => {
	const output = invoke(cwd, { input: settings.options });
	const { facts, surface }: Analysis = JSON.parse(output);

	const located: Fact[] = (facts ?? []).map(({ file, line, ...subject }) => ({
		file,
		line,
		subject,
	}));

	if (settings.review && settings.levels.get("dependencies/tidy") !== "off") {
		located.push(tidy(cwd));
	}

	const outputs = settings.options.generated;

	return evaluate(located, {
		outputs,
		review: settings.review ? { ...settings.review, surface } : undefined,
		record: settings.record,
	}).filter(({ rule }) => settings.levels.get(rule) !== "off");
};
