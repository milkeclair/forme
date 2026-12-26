import { afterEach } from "bun:test";
import {
	mkdirSync,
	mkdtempSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { runProcess } from "../../../tests/run";

const folders: string[] = [];
afterEach(() => {
	for (const folder of folders.splice(0)) {
		rmSync(folder, { recursive: true, force: true });
	}
});

export const check = (files: Record<string, string>, modules: object = {}) => {
	const cwd = mkdtempSync(join(tmpdir(), "forme-level-"));
	folders.push(cwd);
	symlinkSync(resolve("node_modules"), join(cwd, "node_modules"), "dir");
	const project = {
		"forme.json": JSON.stringify({
			typescript: { entries: ["main.ts"], engines: ["compiler"], modules },
		}),
		"tsconfig.json": JSON.stringify({
			compilerOptions: { module: "preserve", types: [], skipLibCheck: true },
		}),
		...files,
	};

	for (const [name, content] of Object.entries(project)) {
		const path = join(cwd, name);
		mkdirSync(dirname(path), { recursive: true });
		writeFileSync(path, content);
	}

	const result = runProcess(
		["node", resolve("dist/forme.js"), "check", "--json", "--write"],
		{ cwd },
	);
	const { diagnostics, boundaries } = JSON.parse(result.stdout.toString());

	return { diagnostics, boundaries, code: result.exitCode };
};
