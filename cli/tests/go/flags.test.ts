import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { runProcess } from "../../../tests/run";

const manifest = "module example.com/tags\n\ngo 1.27.0\n";
const timeout = 60_000;
const tagged = `//go:build integration

package main

func tagged(first,second,third int){}
`;

test(
	"GOFLAGS のビルドタグを解析・lint・整形の全てに引き継ぐ",
	() => {
		const cwd = mkdtempSync(join(tmpdir(), "forme-tags-"));
		const project = join(cwd, "go.mod");
		const source = join(cwd, "integration_test.go");
		const env = { ...process.env, GOFLAGS: "-tags=integration" };
		const command = ["node", resolve("dist/forme.js"), "check", "go"];

		try {
			writeFileSync(project, manifest);
			writeFileSync(join(cwd, "main.go"), "package main\n\nfunc main() {}\n");
			writeFileSync(join(cwd, "forme.json"), JSON.stringify({ go: {} }));
			writeFileSync(source, tagged);

			const result = runProcess(command, { cwd, env });
			const logs = result.stderr.toString();

			expect(logs).toContain("functions/parameterObject");
			expect(logs).toMatch(/integration_test\.go:.*\(gofumpt\)/);
			expect(readFileSync(source, "utf8")).toBe(tagged);

			const fixed = runProcess([...command, "--write"], { cwd, env });

			expect(fixed.stderr.toString()).toContain("functions/parameterObject");
			expect(readFileSync(source, "utf8")).toContain(
				"first, second, third int",
			);
			expect(readFileSync(project, "utf8")).toBe(manifest);
		} finally {
			rmSync(cwd, { recursive: true, force: true });
		}
	},
	timeout,
);
