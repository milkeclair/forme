import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { levels } from "../../tooling/config/levels";
import { paths } from "../../tooling/config/paths";
import { projectIntents } from "../../tooling/config/projects";
import { record } from "../../tooling/config/record";
import { sectionFor } from "../../tooling/config/section";
import { separations } from "../../tooling/config/separations";
import type { Finding, Reporter } from "../../tooling/diagnostics/report";
import { catalog } from "../../tooling/policies/catalog";
import type { ReviewReport } from "../../tooling/policies/evaluate";
import { analyze } from "./analyze";
import { findings } from "./findings";
import { inspect as custom } from "./inspect";
import { writeSpacing } from "./write";

const packageRoot = (path: string) => {
	return ["lakefile.toml", "lakefile.lean"].some((file) =>
		existsSync(join(path, file)),
	);
};

// Lake の既定の検査対象には、実行ファイルから import されないモジュールが含まれない。
const modules = (path: string, parents: string[] = []): string[] => {
	return readdirSync(path, { withFileTypes: true }).flatMap((item) => {
		const name = item.name;

		if (
			name.startsWith(".") ||
			name === "node_modules" ||
			name === "lakefile.lean"
		) {
			return [];
		}

		if (item.isDirectory()) {
			const child = join(path, name);

			return packageRoot(child) ? [] : modules(child, [...parents, name]);
		}

		return item.isFile() && name.endsWith(".lean")
			? [[...parents, name.replace(/\.lean$/, "")].join(".")]
			: [];
	});
};

const maxBuffer = 16_777_216;

const sources = (project: string) => {
	if (!packageRoot(project)) {
		throw Error(
			`${project} に lakefile.toml または lakefile.lean がありません。`,
		);
	}

	const names = modules(project);

	if (names.some((name) => name.startsWith("-"))) {
		throw Error("ハイフンで始まる Lean モジュール名は使用できません。");
	}

	if (!names.length) {
		throw Error(`${project} に検査対象の Lean モジュールがありません。`);
	}

	return names;
};

const lint = (project: string, names: string[]) => {
	// Lake は各モジュールの環境を読み込むため、プロセスを分けて使用メモリを抑える。
	const issues = new Map<string, Finding>();

	for (const name of names) {
		for (const issue of inspect(project, name)) {
			issues.set(JSON.stringify(issue), issue);
		}
	}

	return [...issues.values()];
};

const inspect = (project: string, name: string) => {
	const args = [
		"--wfail",
		"lint",
		"--builtin-only",
		"--linters=.all,-.missingDocs",
		name,
	];
	const result = spawnSync("lake", args, {
		cwd: project,
		encoding: "utf8",
		maxBuffer,
	});

	if (result.error) {
		throw result.error;
	}

	if (result.status === 0) {
		return [];
	}

	return findings(project, `${result.stderr}\n${result.stdout}`);
};

const settings = () => {
	const { config, section } = sectionFor("lean");

	if (config.lean === undefined) {
		throw Error("forme add lean で導入してください。");
	}

	const projects = paths(section.projects ?? ["."]);

	if (!projects.length) {
		throw Error("lean.projects に Lake プロジェクトを指定してください。");
	}

	const options = section.modules ?? {};

	if (!record(options)) {
		throw Error("lean.modules はオブジェクトで指定してください。");
	}

	return {
		projects: new Set(projects),
		levels: levels(section.rules ?? {}, catalog.lean),
		boundaries: {
			intents: projectIntents(projects, options.boundaries),
			separations: separations(projects, options.separations),
		},
		groups: paths(options.groups),
		published: new Set(paths(options.public)),
	};
};

export const checkLean = (output: Reporter, shouldWrite: boolean) => {
	const { projects, levels, boundaries, groups, published } = settings();

	for (const project of projects) {
		const names = sources(project);
		const origin: { language: "lean"; project: string; levels: typeof levels } =
			{ language: "lean", project, levels };
		const records: ReviewReport[] = [];

		const run = () => {
			records.length = 0;
			const errors = lint(project, names);

			if (errors.length) {
				return errors;
			}

			return custom(analyze(project, names), {
				groups,
				published,
				intents: boundaries.intents.get(project) ?? new Map(),
				separations: boundaries.separations.get(project) ?? [],
				record: (items) => records.push(items),
			});
		};

		const initial = run();
		const edits = shouldWrite
			? writeSpacing(
					{ project, names },
					initial.filter((item) => levels.get(item.rule) !== "off"),
				)
			: new Map<string, string>();

		try {
			const issues = edits.size ? run() : initial;

			if (edits.size && issues.some((item) => item.rule.startsWith("lean/"))) {
				throw Error("空行の修正後に Lean の検証に失敗しました。");
			}

			for (const result of records) {
				output.record(origin, result);
			}

			output.report(
				origin,
				issues.map((issue) => ({ ...issue, file: join(project, issue.file) })),
			);
		} catch (error) {
			for (const [file, source] of edits) {
				writeFileSync(file, source);
			}

			throw error;
		}
	}
};
