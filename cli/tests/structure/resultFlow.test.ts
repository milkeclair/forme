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

const api = `import {execute} from "./main";
declare function scenario(title:string,body:()=>void):void;
declare function verify(value:number):void;
declare function createPath():number;
declare function write(path:number):void;
declare function close():void;
declare function prepare(input:number):{save():void};
`;

const suite = `scenario("suite",()=>{
 scenario("log",()=>{
  const input=1;
  prepare(input).save();
  const result=execute(input);
  const value=result*2;
  console.log(value);
  verify(value);
  close();
 });
 scenario("setup",()=>{
  const path=createPath();
  write(path);
  prepare(path).save();
  const result=execute(path);
  verify(result);
 });
 scenario("compare",()=>{
  const left=execute(1);
  const right=execute(2);
  verify(left+right);
 });
});`;

const inspect = (cwd: string, flags: string[]) => {
	const output = runProcess(
		["node", resolve("dist/forme.js"), "check", "--json", ...flags],
		{ cwd },
	);

	return JSON.parse(output.stdout.toString());
};

test("独自のケース内で結果の加工と出力を分け、別の準備や本番には空行を加えない", () => {
	const cwd = mkdtempSync(join(tmpdir(), "forme-flow-"));
	const file = join(cwd, "example.spec.ts");
	const app = join(cwd, "app.ts");
	const original = api + suite;

	try {
		symlinkSync(resolve("node_modules"), join(cwd, "node_modules"), "dir");
		writeFileSync(
			join(cwd, "tsconfig.json"),
			JSON.stringify({
				compilerOptions: { module: "preserve", types: [], skipLibCheck: true },
			}),
		);
		writeFileSync(
			join(cwd, "forme.json"),
			JSON.stringify({
				typescript: { entries: ["main.ts", "app.ts"], engines: ["compiler"] },
			}),
		);
		writeFileSync(
			join(cwd, "main.ts"),
			"export function execute(value:number){return value;}",
		);
		writeFileSync(app, original);
		writeFileSync(file, original);
		const expected = original
			.replaceAll("  const result=", "\n  const result=")
			.replace("  console.log", "\n  console.log")
			.replace("  verify(result)", "\n  verify(result)")
			.replace("  verify(left", "\n  verify(left")
			.replaceAll("\n });\n scenario", "\n });\n\n scenario");

		const { coverage } = inspect(cwd, []);
		const phases = coverage.find(
			(entry: { rule: string }) => entry.rule === "spacing/testPhases",
		);

		expect(phases.unknown.length).toBeGreaterThan(0);

		for (const flags of [["--write"], ["--write"]]) {
			inspect(cwd, flags);

			expect(readFileSync(file, "utf8")).toBe(expected);
			expect(readFileSync(app, "utf8")).toBe(original);
		}
	} finally {
		rmSync(cwd, { recursive: true, force: true });
	}
});
