import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const table = execFileSync("dist/policies", ["--biome"], { encoding: "utf8" });
const target = "languages/typescript/rules/decisions/lookup.ts";
const source = `export const lookup = ${table.trim()} as const;\n`;
const formatted = execFileSync(
	process.execPath,
	[
		"node_modules/@biomejs/biome/bin/biome",
		"format",
		"--config-path=languages/typescript/engines/biome/base.json",
		`--stdin-file-path=${target}`,
	],
	{ input: source, encoding: "utf8" },
);

if (process.argv.includes("--write")) {
	await Bun.write(target, formatted);
} else if (readFileSync(target, "utf8") !== formatted) {
	throw Error(
		"Leanの判定表が変わりました。bun release/build/biome.ts --write で更新してください。",
	);
}
