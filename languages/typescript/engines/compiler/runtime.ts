import { execFileSync } from "node:child_process";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	renameSync,
	rmSync,
} from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { devDependencies } from "../../../../package.json";

const version = devDependencies.typescript;

const resolveApi = (directory: string) => {
	const local = createRequire(join(directory, "package.json"));

	try {
		return local.resolve("typescript/sync");
	} catch (error) {
		if (
			error instanceof Error &&
			"code" in error &&
			(error.code === "MODULE_NOT_FOUND" ||
				error.code === "ERR_PACKAGE_PATH_NOT_EXPORTED")
		) {
			return;
		}

		throw error;
	}
};

// プロジェクトの tsc やロックファイルに触れないよう、別の npm プレフィックスで展開する。
const provision = (directory: string) => {
	const folder = mkdtempSync(join(directory, "install-"));

	try {
		execFileSync(
			"npm",
			[
				"install",
				"--prefix",
				folder,
				"--ignore-scripts",
				"--no-save",
				"--no-package-lock",
				"--no-audit",
				"--no-fund",
				"--prefer-offline",
				"--include=optional",
				`typescript@${version}`,
			],
			{ cwd: folder, stdio: ["ignore", "ignore", "inherit"] },
		);

		if (!resolveApi(folder)) {
			throw Error("TypeScriptの解析APIを取得できませんでした。");
		}

		const target = join(directory, version);

		try {
			renameSync(folder, target);
		} catch (error) {
			if (!existsSync(join(target, "node_modules/typescript/package.json"))) {
				throw error;
			}
		}
	} finally {
		rmSync(folder, { recursive: true, force: true });
	}
};

const isolated = () => {
	const cache = process.env.XDG_CACHE_HOME || join(homedir(), ".cache");
	const directory = join(
		resolve(cache),
		"forme",
		"typescript",
		`${process.platform}-${process.arch}`,
	);
	const target = join(directory, version);

	if (!existsSync(join(target, "node_modules/typescript/package.json"))) {
		mkdirSync(directory, { recursive: true });
		provision(directory);
	}

	const api = resolveApi(target);

	if (!api) {
		throw Error(
			`TypeScriptの解析APIが見つかりません。キャッシュを確認してください。 ${target}`,
		);
	}

	return api;
};

export const runtime = (): typeof import("typescript/sync") => {
	const api =
		resolveApi(process.cwd()) ?? resolveApi(import.meta.dirname) ?? isolated();

	return createRequire(import.meta.url)(api);
};
