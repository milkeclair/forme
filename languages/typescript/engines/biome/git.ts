import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { record } from "../../../../tooling/config/record";

// Biome の CLI フラグは設定より強い。継承元に設定がある場合も Biome に委ねる。
const configured = (file: string, seen: Set<string>): boolean => {
	if (seen.has(file)) {
		return false;
	}

	seen.add(file);
	const source = readFileSync(file, "utf8");
	const text = source
		.replace(/"(?:[^"\\]|\\.)*"|\/\/[^\r\n]*|\/\*[\s\S]*?\*\//g, (token) =>
			token.startsWith("/") ? " " : token,
		)
		.replace(/"(?:[^"\\]|\\.)*"|,(?=\s*[}\]])/g, (token) =>
			token === "," ? "" : token,
		);
	const config: unknown = JSON.parse(text);

	if (!record(config) || "vcs" in config) {
		return true;
	}

	if (!Array.isArray(config.extends)) {
		return false;
	}

	const local = createRequire(file);

	for (const entry of config.extends) {
		if (typeof entry !== "string" || entry === "//") {
			return true;
		}

		const path = resolve(dirname(file), entry);

		if (configured(existsSync(path) ? path : local.resolve(entry), seen)) {
			return true;
		}
	}

	return false;
};

const findRoot = (dir: string): string | undefined => {
	if (existsSync(join(dir, ".gitignore"))) {
		return dir;
	}

	const parent = dirname(dir);

	if (parent === dir || existsSync(join(dir, ".git"))) {
		return;
	}

	return findRoot(parent);
};

export const gitOptions = (base: string | undefined) => {
	const root = findRoot(process.cwd());

	if (!root) {
		return [];
	}

	try {
		if (base && configured(resolve(base), new Set())) {
			return [];
		}
	} catch {
		// 読み込めない設定の診断は Biome が出す。
		return [];
	}

	return [
		"--vcs-enabled=true",
		"--vcs-client-kind=git",
		"--vcs-use-ignore-file=true",
		`--vcs-root=${root}`,
	];
};
