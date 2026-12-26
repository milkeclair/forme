import { expect, test } from "bun:test";
import {
	mkdtempSync,
	readFileSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { runProcess } from "../../../tests/run";

const lines = [
	'import {test as spec,expect as verify} from "bun:test";',
	'import {sum} from "./main";',
	'spec("adds",()=>{',
	"  const input = [1,2];",
	"  const result = sum(input);",
	"  verify(result).toBe(3);",
	"  verify(result).toBeGreaterThan(0);",
	"});",
	"function expect(value: number){return value;}",
	'spec("shadow",()=>{',
	"  const result=sum([]);",
	"  expect(result);",
	"});",
	'spec("comment",()=>{',
	"  const result=sum([]);",
	"  // explanation",
	"  verify(result).toBe(0);",
	"});",
];

const execute = (cwd: string, mode: "check" | "write") => {
	const flags = mode === "write" ? ["--write"] : [];
	const result = runProcess(
		["node", resolve("dist/forme.js"), "check", "--json", ...flags],
		{ cwd },
	);
	const { diagnostics } = JSON.parse(result.stdout.toString());

	return diagnostics.filter(
		(item: { rule: string }) =>
			item.rule === "spacing/testPhases" ||
			item.rule === "spacing/betweenTestCases",
	);
};

test("別名の検証APIを解決し、境界の空行だけを一度挿入する", () => {
	const cwd = mkdtempSync(join(tmpdir(), "forme-phases-"));
	const file = join(cwd, "sum.test.ts");
	const source = lines.join("\r\n");

	try {
		symlinkSync(resolve("node_modules"), join(cwd, "node_modules"), "dir");
		writeFileSync(
			join(cwd, "tsconfig.json"),
			JSON.stringify({
				compilerOptions: {
					module: "preserve",
					types: ["bun"],
					skipLibCheck: true,
				},
			}),
		);
		writeFileSync(
			join(cwd, "forme.json"),
			JSON.stringify({
				typescript: { entries: ["main.ts"], engines: ["compiler"] },
			}),
		);
		writeFileSync(
			join(cwd, "main.ts"),
			"export function sum(values:number[]){return values.length;}",
		);
		writeFileSync(file, source);

		const issues = execute(cwd, "check");

		expect(issues.map((item: { rule: string }) => item.rule)).toEqual([
			"spacing/testPhases",
			"spacing/testPhases",
			"spacing/betweenTestCases",
		]);
		expect(readFileSync(file, "utf8")).toBe(source);

		const fixed = source
			.replace('spec("comment"', '\r\nspec("comment"')
			.replace("  const result =", "\r\n  const result =")
			.replace("  verify(result).toBe(3)", "\r\n  verify(result).toBe(3)");

		expect(execute(cwd, "write")).toEqual([]);
		expect(readFileSync(file, "utf8")).toBe(fixed);
		expect(execute(cwd, "write")).toEqual([]);
		expect(readFileSync(file, "utf8")).toBe(fixed);
	} finally {
		rmSync(cwd, { recursive: true, force: true });
	}
});
