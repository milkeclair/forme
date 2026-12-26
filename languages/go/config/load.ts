import { generated } from "../../../tooling/config/generated";
import { levels } from "../../../tooling/config/levels";
import { paths } from "../../../tooling/config/paths";
import { projectIntents } from "../../../tooling/config/projects";
import { record } from "../../../tooling/config/record";
import { sectionFor } from "../../../tooling/config/section";
import { separations } from "../../../tooling/config/separations";
import { catalog } from "../../../tooling/policies/catalog";

export type Engine = "analyzer" | "golangci-lint";

const selected = (value: unknown): Engine[] => {
	if (
		!Array.isArray(value) ||
		!value.length ||
		!value.every((item) => item === "golangci-lint" || item === "analyzer")
	) {
		throw Error(
			"go.engines には golangci-lint または analyzer を配列で指定してください。",
		);
	}

	return [...new Set(value)];
};

export const load = () => {
	const { section, config } = sectionFor("go");
	const {
		modules = {},
		projects = ["."],
		rules = {},
		engines = ["golangci-lint", "analyzer"],
	} = section;

	if (!record(modules) || !paths(projects).length) {
		throw Error("go.modules と go.projects の設定を確認してください。");
	}

	return {
		current: {
			section,
			config,
			intents: projectIntents(paths(projects), modules.boundaries),
			separations: separations(paths(projects), modules.separations),
		},
		engines: selected(engines),
		projects: paths(projects),
		levels: levels(rules, catalog.go),
		options: {
			generated: generated(section.generated),
			publicEntries: paths(section.publicEntries),
			groups: paths(modules.groups),
			moduleExports: paths(modules.public),
		},
	};
};
