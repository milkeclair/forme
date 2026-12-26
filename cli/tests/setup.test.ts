import { afterEach, expect, test } from "bun:test";
import {
	existsSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { runProcess } from "../../tests/run";

const roots: string[] = [];
const preset = "@milkeclair/forme/biome";

afterEach(() => {
	for (const root of roots.splice(0)) {
		rmSync(root, { recursive: true, force: true });
	}
});

const project = () => {
	const cwd = mkdtempSync(join(tmpdir(), "forme-test-"));
	roots.push(cwd);

	const run = (...args: string[]) => {
		return runProcess(["node", resolve("dist/forme.js"), ...args], {
			cwd,
			env: { ...process.env, npm_config_offline: "true" },
		});
	};

	return { run, file: (path: string) => join(cwd, path) };
};

const configured = (extra: Record<string, string> = {}) => {
	const repo = project();
	const devDependencies = {
		...extra,
		"@biomejs/biome": "2.6.11",
		"@milkeclair/forme": "0.1.0",
	};
	writeFileSync(repo.file("package.json"), JSON.stringify({ devDependencies }));

	return repo;
};

test("GitHubをまとめて導入し、変更済みファイルは明示した場合だけ置き換える", () => {
	const { run, file } = project();
	const template = file(".github/pull_request_template.md");

	expect(run("add", "github").exitCode).toBe(0);
	expect(existsSync(file(".github/ISSUE_TEMPLATE/bug.yml"))).toBe(true);
	expect(existsSync(file(".github/ISSUE_TEMPLATE/proposal.yml"))).toBe(true);

	const original = readFileSync(template, "utf8");
	writeFileSync(template, "edited");

	expect(run("add", "github/pr").exitCode).toBe(0);
	expect(readFileSync(template, "utf8")).toBe("edited");

	expect(run("update", "github/pr", "--force").exitCode).toBe(0);
	expect(readFileSync(template, "utf8")).toBe(original);
});

test("対象の誤記があれば書き込み前に停止する", () => {
	const { run, file } = project();

	expect(run("add", "github", "unknown").exitCode).toBe(1);
	expect(existsSync(file(".github"))).toBe(false);
});

test("リンク先のテンプレートは上書きしない", () => {
	const { run, file } = project();
	symlinkSync(file("."), file(".github"));

	expect(run("add", "github", "--force").exitCode).toBe(1);
	expect(existsSync(file("pull_request_template.md"))).toBe(false);
});

test("既存設定を保持し、再実行しても extends は重複しない", () => {
	const { run, file } = configured();
	const target = file("biome.json");
	const formatter = { enabled: false };
	writeFileSync(
		target,
		JSON.stringify({ formatter, extends: ["./base.json"] }),
	);

	expect(run("add", "typescript/biome").exitCode).toBe(0);
	expect(run("add", "biome").exitCode).toBe(0);
	expect(JSON.parse(readFileSync(target, "utf8"))).toEqual({
		formatter,
		extends: ["./base.json", preset],
	});
});

test("コメント付き設定は保持して手順を表示する", () => {
	const { run, file } = configured();
	const source = "{\n // keep\n}";
	writeFileSync(file("biome.jsonc"), source);

	const result = run("add", "biome");

	expect(result.exitCode).toBe(0);
	expect(result.stderr.toString()).toContain(preset);
	expect(readFileSync(file("biome.jsonc"), "utf8")).toBe(source);
	expect(existsSync(file("biome.json"))).toBe(false);
});

test("Compiler だけを追加し、既存設定を残して後から一式を導入できる", () => {
	const { file, run } = configured({ typescript: "7.1.2" });
	const config = file("forme.json");
	const entries = ["src/main.ts"];
	writeFileSync(config, JSON.stringify({ typescript: { entries } }));

	expect(run("add", "typescript/compiler").exitCode).toBe(0);
	expect(existsSync(file("biome.json"))).toBe(false);
	expect(JSON.parse(readFileSync(config, "utf8")).typescript).toEqual({
		entries,
		engines: ["compiler"],
	});

	expect(
		run("add", "github/pr", "typescript", "typescript/biome").exitCode,
	).toBe(0);
	expect(existsSync(file(".github/pull_request_template.md"))).toBe(true);
	expect(existsSync(file("biome.json"))).toBe(true);
	expect(JSON.parse(readFileSync(config, "utf8")).typescript).toEqual({
		entries,
		engines: ["compiler", "biome"],
	});
});

test("未選択のエンジンは更新対象に含めない", () => {
	const { file, run } = configured({ typescript: "7.1.2" });

	expect(run("add", "typescript/biome").exitCode).toBe(0);
	const config = file("forme.json");
	const source = readFileSync(config, "utf8");

	expect(JSON.parse(source).typescript.engines).toEqual(["biome"]);
	expect(run("update", "typescript/compiler").exitCode).toBe(0);
	expect(readFileSync(config, "utf8")).toBe(source);
});

test("不正なエンジン指定があれば既存設定を保持して停止する", () => {
	const { file, run } = configured();
	const source = '{"typescript":{"engines":["unknown"]}}';
	writeFileSync(file("forme.json"), source);

	expect(run("add", "typescript/biome").exitCode).toBe(1);
	expect(existsSync(file("biome.json"))).toBe(false);
	expect(readFileSync(file("forme.json"), "utf8")).toBe(source);
});
