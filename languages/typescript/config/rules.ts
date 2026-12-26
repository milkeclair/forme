import { plugins } from "../../../biome-manifest.json";
import { checks } from "../rules/registry";

export const typescriptRules = () => {
	const names = new Set([
		"deprecated/api",
		"react/inlineProps",
		"types/duplicateShape",
		"types/overlappingShape",
		...Object.keys(checks),
	]);

	for (const group of plugins.rules) {
		for (const file of Object.values(group)) {
			names.add(
				file.replace("./languages/typescript/rules/", "").replace(/\.ts$/, ""),
			);
		}
	}

	return names;
};
