import { fixSpacing } from "./fixSpacing";

interface FixPlan {
	directory: string;
	minimumPasses: number;
	inspect: () => {
		file: string;
		edit?: { line: number; remove: boolean } | null;
	}[];
}

// 整形と空行の規約が競合しても終了し、残った違反は最後の読み取り専用検査に任せる。
const maxPasses = 3;

export const applyFixes = (plan: FixPlan) => {
	const run = (pass: number) => {
		const spacingChanged = fixSpacing(plan.inspect(), plan.directory);
		const needsAnotherPass = spacingChanged || pass < plan.minimumPasses;

		if (needsAnotherPass && pass < maxPasses) {
			run(pass + 1);
		}
	};

	run(1);
};
