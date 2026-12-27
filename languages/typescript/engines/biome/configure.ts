import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { temporary } from "../../../../tooling/runtime/temporary";
import { gitOptions } from "./git";

export const configure = <T>(outputs: string[], run: (args: string[]) => T) => {
	const base = ["biome.json", "biome.jsonc"].find((file) => existsSync(file));
	const flags = gitOptions(base);

	if (!outputs.length) {
		return run(flags);
	}

	const includes = outputs.map((path) =>
		path.endsWith("/") ? `${path}**` : path,
	);
	includes.push(".forme-config-*/config.json");

	const disabled = { enabled: false };
	const overrides = [
		{ includes, formatter: disabled, linter: disabled, assist: disabled },
	];
	const content = JSON.stringify({
		extends: base ? [resolve(base)] : [],
		overrides,
	});

	return temporary(
		{ file: "config.json", directory: process.cwd(), content },
		(path) => run([...flags, `--config-path=${path}`]),
	);
};
