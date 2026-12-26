import { afterAll, expect, test } from "bun:test";
import {
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { runProcess } from "../../tests/run";

const root = mkdtempSync(join(tmpdir(), "forme-generated-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

const check = (cwd: string) => {
	return runProcess(["node", resolve("dist/forme.js"), "check", "--write"], {
		cwd,
	});
};

test("TypeScriptの出力先を除外し手書き側は整形する", () => {
	const cwd = join(root, "ts");
	mkdirSync(join(cwd, "out"), { recursive: true });
	symlinkSync(resolve("node_modules"), join(cwd, "node_modules"), "dir");
	writeFileSync(join(cwd, "biome.json"), '{"files":{"includes":["**/*.ts"]}}');
	writeFileSync(
		join(cwd, "forme.json"),
		JSON.stringify({ typescript: { engines: ["biome"], generated: ["out/"] } }),
	);
	const code = "export const title=1;";
	writeFileSync(join(cwd, "out", "api.ts"), code);
	writeFileSync(join(cwd, "main.ts"), code);

	const result = check(cwd);

	expect(result.exitCode, result.stderr.toString()).toBe(0);
	expect(readFileSync(join(cwd, "out/api.ts"), "utf8")).toBe(code);
	expect(readFileSync(join(cwd, "main.ts"), "utf8")).not.toBe(code);
});

const timeout = 60_000;

test(
	"Goはコメントのない生成ファイルの内容を保ち、未使用関数を検出する",
	() => {
		const cwd = join(root, "go");
		mkdirSync(cwd);
		writeFileSync(
			join(cwd, "go.mod"),
			"module example.com/fixture\n\ngo 1.27.0\n",
		);
		writeFileSync(
			join(cwd, "forme.json"),
			JSON.stringify({ go: { generated: ["api.go"] } }),
		);
		const code =
			"package main\nfunc Orphan(data,x,y int)int{return data+x+y}\n";
		writeFileSync(join(cwd, "api.go"), code);
		writeFileSync(join(cwd, "main.go"), "package main\nfunc main(){}\n");

		const result = check(cwd);
		const logs = result.stderr.toString();

		expect(logs).toContain("unused/functions");
		expect(logs).not.toContain("functions/parameterObject");
		expect(logs).not.toContain("naming/vagueName");
		expect(readFileSync(join(cwd, "api.go"), "utf8")).toBe(code);
		expect(readFileSync(join(cwd, "main.go"), "utf8")).toContain(
			"func main() {}",
		);
	},
	timeout,
);
