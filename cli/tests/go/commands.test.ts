import { expect, test } from "bun:test";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { goProject } from "./project";

const { cwd, project, config, source, run } = goProject();
const manifest = "module example.com/cli\n\ngo 1.27.5\n";

const timeout = 60_000;

test("Go単独で導入し、選択した解析器だけを更新する", () => {
	writeFileSync(project, manifest);

	expect(run("add", "go/analyzer").exitCode).toBe(0);
	expect(run("update", "go").exitCode).toBe(0);
	expect(JSON.parse(readFileSync(config, "utf8")).go.engines).toEqual([
		"analyzer",
	]);
	expect(existsSync(join(cwd, "package.json"))).toBe(false);
	expect(run("check", "go/golangci-lint").exitCode).toBe(1);
});

test(
	"Goの診断を元の行に戻し、明示された場合だけ空行を追加する",
	() => {
		const code =
			'package main\n\nfunc main() { greet() }\nfunc greet() { println("ready") }\n';
		writeFileSync(project, manifest);
		writeFileSync(config, JSON.stringify({ go: { engines: ["analyzer"] } }));
		writeFileSync(source, code);

		const result = run("check");

		expect(result.stderr.toString()).toContain("spacing/betweenFunctions");
		expect(readFileSync(source, "utf8")).toBe(code);
		expect(run("add", "go").exitCode).toBe(0);

		const fixed = run("check", "go", "--write");

		expect(fixed.exitCode, fixed.stderr.toString()).toBe(0);
		expect(readFileSync(source, "utf8")).toContain("\n\nfunc greet");
		expect(run("check").exitCode).toBe(0);
		expect(readFileSync(project, "utf8")).toBe(manifest);
	},
	timeout,
);

test(
	"Goプロジェクト単位で共通診断の重大度を変更できる",
	() => {
		writeFileSync(project, manifest);
		const go = {
			projects: ["."],
			engines: ["analyzer"],
			rules: { naming: { wordCount: "info" } },
		};
		writeFileSync(config, JSON.stringify({ go }));
		writeFileSync(
			source,
			"package main\n\nfunc main() { oneTwoThreeFour() }\n\nfunc oneTwoThreeFour() {}\n",
		);

		const result = run("check", "go/analyzer");

		expect(result.stderr.toString()).toContain("info  naming/wordCount");

		const json = run("check", "go/analyzer", "--json");

		expect(json.exitCode).toBe(result.exitCode);
		expect(JSON.parse(json.stdout.toString()).diagnostics).toContainEqual(
			expect.objectContaining({
				language: "go",
				project: ".",
				level: "info",
				rule: "naming/wordCount",
			}),
		);
		expect(result.exitCode, result.stderr.toString()).toBe(0);
	},
	timeout,
);

test(
	"Goのモジュール公開は公開関数を到達可能にしない",
	() => {
		writeFileSync(project, manifest);
		const directory = join(cwd, "lib", "deep");
		mkdirSync(directory, { recursive: true });
		writeFileSync(
			join(directory, "api.go"),
			"package deep\n\nfunc Read() {}\n\nfunc Spare() {}\n",
		);
		writeFileSync(
			source,
			'package main\n\nimport "example.com/cli/lib/deep"\n\nfunc main() { deep.Read() }\n',
		);
		const go = { engines: ["analyzer"], modules: { public: ["lib/deep"] } };
		writeFileSync(config, JSON.stringify({ go }));

		const logs = run("check").stderr.toString();

		expect(logs).toContain("Spare");
		expect(logs).not.toContain("modules/privateImport");
	},
	timeout,
);

test(
	"go mod tidy の差分を報告し、--write でも依存関係には触れない",
	() => {
		const extra =
			manifest +
			"\nrequire example.org/unused v1.0.0\n\nreplace example.org/unused => ./unused\n";
		writeFileSync(project, extra);
		writeFileSync(config, JSON.stringify({ go: { engines: ["analyzer"] } }));
		writeFileSync(source, "package main\n\nfunc main() {}\n");

		const result = run("check", "go", "--write", "--json");
		const { diagnostics } = JSON.parse(result.stdout.toString());

		expect(diagnostics).toContainEqual(
			expect.objectContaining({
				rule: "dependencies/tidy",
				message: expect.stringContaining("example.org/unused"),
			}),
		);
		expect(readFileSync(project, "utf8")).toBe(extra);
	},
	timeout,
);
