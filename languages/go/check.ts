import { existsSync } from "node:fs";
import { join } from "node:path";
import type { Reporter } from "../../tooling/diagnostics/report";
import { applyFixes } from "../../tooling/policies/applyFixes";
import { type Engine, load } from "./config/load";
import { analyze } from "./engines/analyze";
import { lint } from "./engines/lint";

// hostport の修正で生じる文字列変換は、次の巡回で perfsprint が簡略化する。
const lintPasses = 2;

const checkProject = (
	project: string,
	options: {
		settings: ReturnType<typeof load>;
		write: boolean;
		selected: Engine[];
		output: Reporter;
	},
) => {
	const { settings, write, selected, output } = options;
	const hasLint = selected.includes("golangci-lint");
	const hasAnalyzer = selected.includes("analyzer");

	const run = (mode: "fix" | "check") => {
		if (hasLint) {
			const findings = lint(project, {
				mode,
				outputs: settings.options.generated,
			});

			if (mode === "check") {
				output.report({ language: "go", project, isLinter: true }, findings);
			}
		}

		if (!hasAnalyzer) {
			return [];
		}

		const review =
			mode === "check"
				? {
						groups: settings.options.groups,
						separations: settings.current.separations.get(project) ?? [],
						intents: settings.current.intents.get(project) ?? new Map(),
					}
				: undefined;

		return analyze(project, {
			options: settings.options,
			levels: settings.levels,
			review,
			record: (items) => output.record({ language: "go", project }, items),
		});
	};

	if (write) {
		applyFixes({
			directory: project,
			minimumPasses: hasLint ? lintPasses : 1,
			inspect: () => run("fix"),
		});
	}

	const issues = run("check");

	if (!hasAnalyzer) {
		return;
	}

	output.report(
		{ language: "go", project, levels: settings.levels },
		issues.map((issue) => ({ ...issue, file: join(project, issue.file) })),
	);
};

export const checkGo = (options: {
	output: Reporter;
	write: boolean;
	engines: Engine[];
}) => {
	const settings = load();
	const selected = options.engines.length ? options.engines : settings.engines;

	for (const engine of selected) {
		if (!settings.current.config.go || !settings.engines.includes(engine)) {
			throw Error(`forme add go/${engine} で導入してください。`);
		}
	}

	for (const project of settings.projects) {
		if (!existsSync(join(project, "go.mod"))) {
			throw Error(`${project} に go.mod がありません。`);
		}

		checkProject(project, {
			settings,
			write: options.write,
			selected,
			output: options.output,
		});
	}
};
