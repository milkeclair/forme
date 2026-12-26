import { plugins } from "../../../biome-manifest.json";
import { catalog } from "../../../tooling/policies/catalog";

export const typescriptRules = () => {
	const names = new Set(["deprecated/api", ...catalog.typescript]);

	for (const group of plugins.rules) {
		for (const file of Object.values(group)) {
			names.add(
				file.replace("./languages/typescript/rules/", "").replace(/\.ts$/, ""),
			);
		}
	}

	return names;
};
