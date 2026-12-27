import { expect, test } from "bun:test";
import { capture } from "./capture";

test("大きな標準入力と診断出力、標準エラーを末尾まで独立して受け取る", () => {
	const size = 17_825_792;
	const input = `${"x".repeat(size)}終端`;
	const script = `
 const fs=require("node:fs");
 const text=fs.readFileSync(0,"utf8");
 fs.writeFileSync(1,text);
 fs.writeFileSync(2,text+" error");
 process.exitCode=1;
 `;

	const result = capture(["node", "-e", script], { input });

	expect(result.status).toBe(1);
	expect(result.stdout === input).toBe(true);
	expect(result.stderr === `${input} error`).toBe(true);
});

test("起動できなかったコマンドを診断なしとして扱わない", () => {
	expect(() => capture(["forme-missing-executable"])).toThrow();
});
