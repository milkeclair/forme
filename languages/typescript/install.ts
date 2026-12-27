import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { checkPath } from "../../tooling/installation/checkPath";
import { type Engine, read } from "./config/read";
import { merge } from "./merge";

const packages = { biome: "@biomejs/biome", compiler: "typescript" };
const cli = "@milkeclair/forme";
const locks = [
	["bun.lock", "bun"],
	["bun.lockb", "bun"],
	["pnpm-lock.yaml", "pnpm"],
	["yarn.lock", "yarn"],
	["package-lock.json", "npm"],
];

const manager = () => {
	const matches = new Set(
		locks.filter(([file]) => existsSync(file)).map(([, tool]) => tool),
	);

	if (matches.size > 1) {
		throw Error(
			"異なるパッケージマネージャーのロックファイルが混在しています。",
		);
	}

	return [...matches][0] ?? "npm";
};

const dependencies = () => {
	if (!existsSync("package.json")) {
		return [];
	}

	const manifest = JSON.parse(readFileSync("package.json", "utf8"));

	return Object.keys({ ...manifest.dependencies, ...manifest.devDependencies });
};

const installTools = (tools: string[], isUpdate: boolean) => {
	if (!tools.length) {
		return;
	}

	const tool = manager();
	const command = tool === "npm" ? ["install", "--prefix", "."] : ["add"];

	if (!isUpdate && (tool === "npm" || tool === "pnpm")) {
		command.push("--prefer-offline");
	}

	// npm は明示したタグを依存ツリーの構築前にも解決する。
	const initial =
		tool === "npm" &&
		!isUpdate &&
		!existsSync("package-lock.json") &&
		!existsSync("npm-shrinkwrap.json") &&
		!existsSync("node_modules");
	const specs = initial ? tools : tools.map((name) => `${name}@latest`);

	execFileSync(tool, [...command, "-D", ...specs], { stdio: "inherit" });
};

export const install = ({
	update,
	engines,
}: {
	update: boolean;
	engines: Engine[];
}) => {
	const file = "forme.json";
	checkPath(file);
	const current = read();
	const installed = dependencies();

	const selected = update
		? engines.filter(
				(engine) =>
					installed.includes(cli) &&
					installed.includes(packages[engine]) &&
					(!current.engines || current.engines.includes(engine)),
			)
		: engines;

	if (!selected.length) {
		return;
	}

	const biome = selected.includes("biome") ? merge() : undefined;
	const tools = [cli, ...selected.map((engine) => packages[engine])];
	installTools(
		tools.filter((tool) => update || !installed.includes(tool)),
		update,
	);

	if (biome?.content) {
		writeFileSync(biome.file, biome.content);
		console.log("設定", biome.file);
	}

	if (
		!update &&
		selected.some((engine) => !current.engines?.includes(engine))
	) {
		const enabled = new Set([...(current.engines ?? []), ...selected]);
		const typescript = { ...current.section, engines: [...enabled] };
		const config = { ...current.config, typescript };
		writeFileSync(file, `${JSON.stringify(config, null, "\t")}\n`);
		console.log("設定", file);
	}
};
