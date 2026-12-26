import { afterAll, beforeEach, expect, test } from "bun:test";
import {
	mkdtempSync,
	readFileSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { runProcess } from "../../tests/run";

const cwd = mkdtempSync(join(tmpdir(), "forme-check-"));
afterAll(() => rmSync(cwd, { recursive: true, force: true }));
symlinkSync(resolve("node_modules"), join(cwd, "node_modules"), "dir");
const plugin = resolve("languages/typescript/rules/syntax/noDynamicImport.ts");
writeFileSync(
	join(cwd, "biome.json"),
	JSON.stringify({ plugins: [plugin], files: { includes: ["*.ts"] } }),
);

const run = (...args: string[]) => {
	return runProcess(["node", resolve("dist/forme.js"), "check", ...args], {
		cwd,
	});
};

beforeEach(() => {
	for (const file of [
		"sample.ts",
		"tsconfig.json",
		"forme.json",
		"library.d.ts",
	]) {
		rmSync(join(cwd, file), { force: true });
	}

	const result = run("--write");
	expect(result.exitCode, result.stderr.toString()).toBe(0);
});

test("静的な指定でも動的importを検出し、プロジェクト設定で重大度を変えられる", () => {
	const source = join(cwd, "sample.ts");
	writeFileSync(source, 'import("./sample");\n');

	const result = run();

	expect(result.stderr.toString()).toContain("syntax/noDynamicImport");
	expect(result.exitCode).toBe(1);

	const rules = { syntax: { noDynamicImport: "info" } };
	writeFileSync(
		join(cwd, "forme.json"),
		JSON.stringify({ typescript: { rules } }),
	);

	const info = run();

	expect(info.stderr.toString()).toContain("info  syntax/noDynamicImport");
	expect(info.exitCode, info.stderr.toString()).toBe(0);
});

test("明示した場合だけ整形する", () => {
	const source = join(cwd, "sample.ts");
	writeFileSync(source, "export const example=1;");

	expect(run().exitCode).toBe(1);
	expect(readFileSync(source, "utf8")).toBe("export const example=1;");
	expect(run("--write").exitCode).toBe(0);
	expect(readFileSync(source, "utf8")).toBe("export const example = 1;\n");
});

test("型エラーと型定義由来の非推奨APIを同時に検出する", () => {
	writeFileSync(
		join(cwd, "tsconfig.json"),
		JSON.stringify({
			compilerOptions: { types: [], skipLibCheck: true },
			include: ["sample.ts", "library.d.ts"],
		}),
	);
	writeFileSync(
		join(cwd, "library.d.ts"),
		'declare module "library" {\n/** @deprecated Use next instead. */\nexport function oldApi(): void;\n}',
	);
	writeFileSync(
		join(cwd, "sample.ts"),
		'import { oldApi } from "library";\noldApi();\ndocument.execCommand("copy");\nexport const title: string = 1;\n',
	);

	const result = run();
	const logs = result.stderr.toString();

	expect(result.exitCode).toBe(1);
	expect(logs).toContain("deprecated/api");
	expect(logs).toContain("oldApi");
	expect(logs).toContain("execCommand");
	expect(logs).toContain("TS2322");
});

test("Biome のみを選ぶと tsconfig があっても型検査を実行しない", () => {
	writeFileSync(join(cwd, "sample.ts"), "export const title: string = 1;\n");
	writeFileSync(join(cwd, "tsconfig.json"), "{}");
	writeFileSync(
		join(cwd, "forme.json"),
		JSON.stringify({ typescript: { engines: ["biome"] } }),
	);

	expect(run().exitCode).toBe(0);
	expect(run("typescript").exitCode).toBe(0);
	expect(run("typescript/compiler").exitCode).toBe(1);
});

test("一式を導入しても個別に実行できる", () => {
	writeFileSync(join(cwd, "sample.ts"), "export const title: string = 1;\n");
	writeFileSync(
		join(cwd, "tsconfig.json"),
		JSON.stringify({ compilerOptions: { types: [], skipLibCheck: true } }),
	);
	writeFileSync(
		join(cwd, "forme.json"),
		JSON.stringify({ typescript: { engines: ["biome", "compiler"] } }),
	);

	expect(run("typescript/biome").exitCode).toBe(0);
	expect(run("typescript").stderr.toString()).toContain("TS2322");

	writeFileSync(join(cwd, "sample.ts"), "export const title:string=1;");

	const result = run("typescript/compiler", "--write");

	expect(result.stderr.toString()).toContain("TS2322");
	expect(readFileSync(join(cwd, "sample.ts"), "utf8")).toBe(
		"export const title:string=1;",
	);
});

test("JSON は info の診断を含め、通常表示と同じ終了コードを返す", () => {
	const rules = { syntax: { noDynamicImport: "info" } };
	writeFileSync(
		join(cwd, "forme.json"),
		JSON.stringify({ typescript: { rules } }),
	);
	writeFileSync(join(cwd, "sample.ts"), 'import("./sample");\n');

	const result = run("--json", "typescript/biome");
	const { diagnostics } = JSON.parse(result.stdout.toString());

	expect(result.exitCode).toBe(0);
	expect(diagnostics).toContainEqual(
		expect.objectContaining({
			language: "typescript",
			rule: "syntax/noDynamicImport",
			level: "info",
			why: expect.stringContaining("依存"),
		}),
	);
});

test("JSON で対象の指定ミスも1つの文書として扱える", () => {
	const result = run("unknown", "--json");
	const { diagnostics } = JSON.parse(result.stdout.toString());

	expect(result.exitCode).toBe(1);
	expect(diagnostics[0]).toMatchObject({
		language: "cli",
		level: "error",
		rule: "forme/check",
	});
});
