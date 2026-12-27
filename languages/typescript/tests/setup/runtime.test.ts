import { expect, test } from "bun:test";
import {
	copyFileSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { devDependencies } from "../../../../package.json";
import { runProcess } from "../../../../tests/run";

const cliFixture = (cwd: string, cache: string) => {
	mkdirSync(join(cwd, "dist"));
	mkdirSync(join(cwd, "policies"));
	writeFileSync(join(cwd, "policies/lakefile.toml"), "");
	symlinkSync(resolve("dist/policies"), join(cwd, "dist/policies"));

	const cli = join(cwd, "dist/forme.mjs");
	copyFileSync(resolve("dist/forme.js"), cli);
	const env = {
		...process.env,
		XDG_CACHE_HOME: cache,
		npm_config_offline: "true",
	};

	return { cli, env };
};

test("解析APIがないときに分離したコンパイラを使い、利用側の依存を保つ", () => {
	const cwd = mkdtempSync(join(tmpdir(), "forme-runtime-"));

	try {
		const cache = join(cwd, "cache");
		const tools = join(
			cache,
			"forme",
			"typescript",
			`${process.platform}-${process.arch}`,
			devDependencies.typescript,
			"node_modules",
		);
		const local = join(cwd, "node_modules/typescript");
		const manifest = join(local, "package.json");

		const original = JSON.stringify({ name: "typescript", exports: {} });
		mkdirSync(local, { recursive: true });
		mkdirSync(tools, { recursive: true });
		symlinkSync(
			resolve("node_modules/typescript"),
			join(tools, "typescript"),
			"dir",
		);
		writeFileSync(manifest, original);
		writeFileSync(
			join(cwd, "tsconfig.json"),
			'{"compilerOptions":{"types":[],"skipLibCheck":true}}',
		);
		writeFileSync(join(cwd, "main.ts"), 'export const value:number="invalid";');
		writeFileSync(
			join(cwd, "forme.json"),
			'{"typescript":{"engines":["compiler"]}}',
		);

		const { cli, env } = cliFixture(cwd, cache);

		const result = runProcess(["node", cli, "check", "--json"], { cwd, env });

		expect(result.stdout.toString()).toContain("TS2322");
		expect(readFileSync(manifest, "utf8")).toBe(original);
	} finally {
		rmSync(cwd, { recursive: true, force: true });
	}
});
