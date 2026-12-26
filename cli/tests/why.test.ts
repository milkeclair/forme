import { expect, test } from "bun:test";
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { runProcess } from "../../tests/run";

const run = (cwd: string, ...args: string[]) => {
	return runProcess(["node", resolve("dist/forme.js"), ...args], { cwd });
};

test("設定のない場所から正式名と短縮名で同じ採用理由を取得できる", () => {
	const full = run(tmpdir(), "why", "naming/wordCount");
	const short = run(tmpdir(), "why", "wordCount");

	expect(full.exitCode).toBe(0);
	expect(full.stdout.toString()).toContain("3単語");
	expect(short.stdout.toString()).toBe(full.stdout.toString());
	expect(run(tmpdir(), "why", "bodyclose").stdout.toString()).toContain("HTTP");
	expect(run(tmpdir(), "why", "noMagicNumbers").stdout.toString()).toContain(
		"lint/style/noMagicNumbers",
	);
});

test.each([
	{ args: [] },
	{ args: ["unknown"] },
	{ args: ["wordCount", "extra"] },
])("規約名の不足・誤り・過剰な引数を拒否する %j", ({ args }) => {
	const result = run(tmpdir(), "why", ...args);

	expect(result.exitCode).toBe(1);
	expect(result.stdout.toString()).toBe("");
	expect(result.stderr.toString().length).toBeGreaterThan(0);
});

test("同じ違反が複数あっても理由は通常表示で1回、JSONでは各診断に付く", () => {
	const cwd = mkdtempSync(join(tmpdir(), "forme-why-"));

	try {
		symlinkSync(resolve("node_modules"), join(cwd, "node_modules"), "dir");
		writeFileSync(
			join(cwd, "tsconfig.json"),
			'{"compilerOptions":{"types":[],"skipLibCheck":true}}',
		);
		writeFileSync(
			join(cwd, "forme.json"),
			'{"typescript":{"entries":["main.ts"],"engines":["compiler"]}}',
		);
		writeFileSync(
			join(cwd, "main.ts"),
			"const oneTwoThreeFour=1;const oneTwoThreeFive=2;",
		);

		const why = run(cwd, "why", "wordCount")
			.stdout.toString()
			.trim()
			.split("\n")[1]
			.trim();

		const text = run(cwd, "check");
		const json = run(cwd, "check", "--json");
		const { diagnostics } = JSON.parse(json.stdout.toString());
		const matches = diagnostics.filter(
			(item: { rule: string }) => item.rule === "naming/wordCount",
		);

		expect(text.exitCode).toBe(1);
		expect(json.exitCode).toBe(text.exitCode);
		expect(text.stderr.toString().split(why)).toHaveLength(2);
		expect(matches.map((item: { why: string }) => item.why)).toEqual([
			why,
			why,
		]);
	} finally {
		rmSync(cwd, { recursive: true, force: true });
	}
});
