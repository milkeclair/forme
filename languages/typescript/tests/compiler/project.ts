import {
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { runProcess } from "../../../../tests/run";

export const project = (
	files: Record<string, string>,
	settings: Record<string, unknown> = {},
) => {
	const cwd = mkdtempSync(join(tmpdir(), "forme-project-"));

	try {
		symlinkSync(resolve("node_modules"), join(cwd, "node_modules"), "dir");
		const compilerOptions = {
			strict: true,
			types: [],
			skipLibCheck: true,
			jsx: "preserve",
			module: "preserve",
		};
		const sources = {
			"package.json": "{}",
			"tsconfig.json": JSON.stringify({ compilerOptions }),
			"forme.json": JSON.stringify({
				typescript: {
					engines: ["compiler"],
					entries: ["main.ts"],
					...settings,
				},
			}),
			...files,
		};

		for (const [file, source] of Object.entries(sources)) {
			const target = join(cwd, file);
			mkdirSync(dirname(target), { recursive: true });
			writeFileSync(target, source);
		}

		const result = runProcess(
			["node", resolve("dist/forme.js"), "check", "--write"],
			{
				cwd,
			},
		);

		return {
			code: result.exitCode,
			logs: result.stderr.toString(),
			source: readFileSync(join(cwd, "main.ts"), "utf8"),
		};
	} finally {
		rmSync(cwd, { force: true, recursive: true });
	}
};
