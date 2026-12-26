import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Fact } from "../../../../tooling/policies/subject";
import type { Graph } from "../../engines/compiler/graph/inspect";
import { manifest } from "../../engines/compiler/graph/manifest";

const usesTool = (name: string, commands: Set<string>) => {
	const { bin } = manifest(join("node_modules", name, "package.json"));

	if (typeof bin === "string") {
		return commands.has(name.split("/").at(-1) ?? name);
	}

	return Object.keys(bin ?? {}).some((command) => commands.has(command));
};

const biomeConfig = () => {
	const file = ["biome.json", "biome.jsonc"].find((file) => existsSync(file));

	return file ? readFileSync(file, "utf8") : "";
};

export const unusedDependencies = ({
	production,
	tests,
	project: { types },
}: Pick<Graph, "production" | "tests" | "project">) => {
	const pkg = manifest();
	const names = Object.keys(pkg.dependencies);
	const commands = new Set(
		Object.values(pkg.scripts ?? {})
			.join(" ")
			.split(/[\s;&|]+/),
	);

	const used = [...production.packages, ...tests.packages];
	const config = biomeConfig();
	const imported = (name: string) =>
		used.some((path) => path === name || path.startsWith(`${name}/`));

	return names.map<Fact>((name) => {
		const target = name.slice("@types/".length);

		return {
			file: "package.json",
			subject: {
				kind: "packageUse",
				name,
				imported: imported(name),
				typeUse: types.includes(target) || imported(target),
				configured: config.includes(`"${name}/`),
				command: usesTool(name, commands),
			},
		};
	});
};
