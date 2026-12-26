import type { Level } from "../config/levels";
import type { Separation } from "../config/separations";
import type { ReviewReport } from "../policies/evaluate";
import type { Boundary } from "../policies/explain";
import { reasons } from "./reasons";

export interface Finding {
	details?: { info?: boolean; evidence?: unknown };
	rule: string;
	file: string;
	message: string;
	edit?: { line: number; remove: boolean } | null;
}

interface Origin {
	language: "typescript" | "go" | "lean" | "cli";
	project: string;
	levels?: Map<string, Level>;
	isLinter?: boolean;
}

const severity = (
	issue: Pick<Finding, "details" | "rule">,
	origin: Pick<Origin, "levels">,
) => {
	return (
		origin.levels?.get(issue.rule) ?? (issue.details?.info ? "info" : "error")
	);
};

const printIssue = (issue: Finding, origin: Origin) => {
	const { file, rule, message } = issue;

	if (origin.isLinter) {
		console.error(`${file}: ${message} (${rule})`);

		return;
	}

	if (origin.language === "cli") {
		console.error(message);

		return;
	}

	console.error(`${file}  ${severity(issue, origin)}  ${rule}\n  ${message}`);
};

const explain = (rule: string, explained: Set<string>) => {
	const why = reasons.get(rule);

	if (why && !explained.has(rule)) {
		console.error(`  理由  ${why}`);
		explained.add(rule);
	}
};

const reviews = (isJson: boolean) => {
	const boundaries: (Boundary & Pick<Origin, "language" | "project">)[] = [];

	const coverage: (ReviewReport["coverage"][number] &
		Pick<Origin, "language" | "project">)[] = [];
	const separations: (Separation & Pick<Origin, "language" | "project">)[] = [];

	const record = (
		origin: Pick<Origin, "language" | "project">,
		result: ReviewReport,
	) => {
		if (!isJson) {
			return;
		}

		const { language, project } = origin;

		for (const item of result.items) {
			boundaries.push({ ...item, language, project });
		}

		for (const item of result.coverage) {
			coverage.push({ ...item, language, project });
		}

		for (const pair of result.separations ?? []) {
			separations.push({ ...pair, language, project });
		}
	};

	return { record, boundaries, separations, coverage };
};

export const createReport = (isJson: boolean) => {
	const diagnostics: Record<string, unknown>[] = [];
	const explained = new Set<string>();

	const { record, boundaries, separations, coverage } = reviews(isJson);

	const report = (origin: Origin, findings: Finding[]) => {
		const { language, project } = origin;

		for (const issue of findings) {
			const { rule, file, message } = issue;
			const level = severity(issue, origin);

			if (level === "off") {
				continue;
			}

			if (isJson) {
				diagnostics.push({
					language,
					project,
					rule,
					file,
					message,
					level,
					why: reasons.get(rule) ?? null,
					evidence: issue.details?.evidence,
				});
			} else {
				printIssue(issue, origin);
				explain(rule, explained);
			}

			if (level === "error") {
				process.exitCode = 1;
			}
		}
	};

	const flush = () => {
		if (isJson) {
			console.log(
				JSON.stringify({
					diagnostics,
					boundaries,
					coverage,
					separations,
				}),
			);
		}
	};

	return { report, record, flush };
};

export type Reporter = ReturnType<typeof createReport>;
