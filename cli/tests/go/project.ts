import { afterAll } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { runProcess } from "../../../tests/run";

export const goProject = () => {
	const cwd = mkdtempSync(join(tmpdir(), "forme-go-"));
	const project = join(cwd, "go.mod");
	const config = join(cwd, "forme.json");
	const source = join(cwd, "main.go");
	afterAll(() => rmSync(cwd, { recursive: true, force: true }));

	const run = (...args: string[]) => {
		return runProcess(["node", resolve("dist/forme.js"), ...args], { cwd });
	};

	return { cwd, project, config, source, run };
};
