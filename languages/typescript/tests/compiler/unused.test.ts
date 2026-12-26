import { expect, test } from "bun:test";
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { runProcess } from "../../../../tests/run";

const check = (files: Record<string, string>) => {
	const cwd = mkdtempSync(join(tmpdir(), "forme-unused-"));

	try {
		symlinkSync(resolve("node_modules"), join(cwd, "node_modules"), "dir");
		const project = {
			compilerOptions: {
				skipLibCheck: true,
				types: [],
				paths: { "@lib": ["./lib.ts"] },
			},
			include: ["*.ts"],
		};
		const sources = {
			"biome.json": JSON.stringify({ files: { includes: ["*.ts"] } }),
			"tsconfig.json": JSON.stringify(project),
			"package.json": JSON.stringify({ exports: { ".": "./main.ts" } }),
			...files,
		};

		for (const [file, source] of Object.entries(sources)) {
			writeFileSync(join(cwd, file), source);
		}

		const result = runProcess(
			["node", resolve("dist/forme.js"), "check", "--write"],
			{ cwd },
		);

		return { code: result.exitCode, logs: result.stderr.toString() };
	} finally {
		rmSync(cwd, { force: true, recursive: true });
	}
};

test("パスエイリアス・別名・型・副作用importと公開入口をたどる", () => {
	const result = check({
		"main.ts":
			'import { read as load, type Key } from "@lib"; import "./init"; export const answer: Key = load();',
		"lib.ts": "export type Key = string; export function read(){return 'ok';}",
		"init.ts": "console.log('init');",
	});

	expect(result.code, result.logs).toBe(0);
});

test("孤立した参照、未使用の公開名、テストのみの利用を区別する", () => {
	const { code, logs } = check({
		"main.ts": 'import {read} from "./lib"; read();',
		"lib.ts":
			"export function read(){} export const unused=1; export const fixture=2;",
		"orphan.ts": 'import "./lib";',
		"main.test.ts": 'import {fixture} from "./lib"; console.log(fixture);',
	});

	expect(code).toBe(1);
	expect(logs).toContain("orphan.ts  error  unused/files");
	expect(logs).toContain("unused は参照されていません");
	expect(logs).toContain("fixture はテストからのみ");
});

test("スコープ付きのサブパスを認識し、未参照の依存だけを報告する", () => {
	const { logs, code } = check({
		"main.ts": 'import "@scope/used/feature";',
		"library.d.ts": 'declare module "@scope/used/feature";',
		"package.json": JSON.stringify({
			main: "main.ts",
			dependencies: { "@scope/used": "1", unused: "1" },
			devDependencies: { tool: "1" },
		}),
	});

	expect(code).toBe(1);
	expect(logs).toContain("unused/dependencies");
	expect(logs).toContain("unused の利用");
	expect(logs).toContain("tool の利用");
	expect(logs).not.toContain("@scope/used の利用");
});
