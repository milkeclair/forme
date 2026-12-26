import type { Engine as GoEngine } from "../../languages/go/config/load";
import type { Engine } from "../../languages/typescript/config/read";

const addTemplate = (name: string, templates: Set<string>) => {
	if (name === "github") {
		templates.add("github/pr");
		templates.add("github/issue");

		return true;
	}

	if (name === "github/pr" || name === "github/issue") {
		templates.add(name);

		return true;
	}

	return false;
};

export const targets = (names: string[]) => {
	const lean = new Set<string>();
	const go = new Set<GoEngine>();
	const typescript = new Set<Engine>();
	const templates = new Set<string>();

	for (const name of names) {
		if (addTemplate(name, templates)) {
			continue;
		}

		switch (name) {
			case "lean":
			case "lean/lake":
				lean.add("lake");
				break;

			case "go":
				go.add("golangci-lint");
				go.add("analyzer");
				break;

			case "go/golangci-lint":
				go.add("golangci-lint");
				break;

			case "go/analyzer":
				go.add("analyzer");
				break;

			case "typescript":
				typescript.add("biome");
				typescript.add("compiler");
				break;

			case "biome":
			case "typescript/biome":
				typescript.add("biome");
				break;

			case "typescript/compiler":
				typescript.add("compiler");
				break;

			default:
				throw Error(`不明な対象です: ${name}`);
		}
	}

	return {
		lean: lean.size > 0,
		go: [...go],
		typescript: [...typescript],
		templates: [...templates],
	};
};
