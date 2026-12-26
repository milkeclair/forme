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

export const run = (files: Record<string, string>, modules: object = {}) => {
	const cwd = mkdtempSync(join(tmpdir(), "forme-structure-"));
	try {
		symlinkSync(resolve("node_modules"), join(cwd, "node_modules"), "dir");
		const typescript = { entries: ["main.ts"], engines: ["compiler"], modules };
		writeFileSync(join(cwd, "forme.json"), JSON.stringify({ typescript }));
		writeFileSync(
			join(cwd, "tsconfig.json"),
			JSON.stringify({
				compilerOptions: { module: "preserve", types: [], skipLibCheck: true },
			}),
		);

		for (const [name, content] of Object.entries(files)) {
			const file = join(cwd, name);
			mkdirSync(dirname(file), { recursive: true });
			writeFileSync(file, content);
		}

		const result = runProcess(
			["node", resolve("dist/forme.js"), "check", "--json"],
			{ cwd },
		);
		const { diagnostics, coverage, separations } = JSON.parse(
			result.stdout.toString(),
		);

		return { diagnostics, coverage, separations };
	} finally {
		rmSync(cwd, { recursive: true, force: true });
	}
};
