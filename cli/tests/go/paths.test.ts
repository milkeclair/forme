import { expect, test } from "bun:test";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { goProject } from "./project";

const { cwd, project, source, config, run } = goProject();
const timeout = 60000;
const rule = "tests/pathCoverage";
const body = `package main

func adult(age int) bool { return age >= 18 }
func permitted(age int) bool { return adult(age) }
func main() {}
`;

const inspect = (suite: string, sourceText = body) => {
	writeFileSync(project, "module example.org/paths\n\ngo 1.23.0\n");
	writeFileSync(source, sourceText);
	writeFileSync(config, JSON.stringify({ go: { engines: ["analyzer"] } }));
	writeFileSync(
		join(cwd, "main_test.go"),
		`package main

import "testing"

func TestAdult(t *testing.T) {
 ${suite}
}
`,
	);

	const result = run("check", "--json");
	const report = JSON.parse(result.stdout.toString());
	const summary = report.coverage.find(
		(item: { rule: string }) => item.rule === rule,
	);
	const errors = report.diagnostics.filter(
		(item: { rule: string }) => item.rule === rule,
	);

	return { summary, errors };
};

test(
	"Go のテーブルの各行から関数を経由して境界の検証をたどる",
	() => {
		const suite = `
 rows := []struct{ age int; want bool }{{17,false},{18,true},{19,true}}
 for _, row := range rows {
  got := permitted(row.age)
  if got != row.want { t.Fatal(got) }
 }
 `;

		const { summary, errors } = inspect(suite);

		expect(errors).toEqual([]);
		expect(summary.outcomes).toContainEqual(
			expect.objectContaining({
				condition: expect.stringContaining("引数1 == 18"),
				status: "valid",
			}),
		);
	},
	timeout,
);

test(
	"Go のログ出力と別の呼び出しの検証を合成しない",
	() => {
		const suite = `
 if adult(17) { t.Fatal("minor") }
 t.Log(adult(18))
 if !adult(19) { t.Fatal("adult") }
 `;

		const { errors } = inspect(suite);

		expect(errors).toHaveLength(1);
		expect(errors[0].message).toContain("引数1 == 18");
	},
	timeout,
);

test(
	"ループ内でも同じ値を返せるときは入力だけで検証済みにしない",
	() => {
		const suite = `
 if hasRoom(0) { t.Fatal("empty") }
 if hasRoom(2) { t.Fatal("early return") }
 `;
		const sourceText = `package main
func hasRoom(size int) bool {
 if size == 0 { return false }
 for i := 0; i < size; i++ {
  if i == 1 { return false }
 }
 return true
}
func main() {}
`;

		const { summary, errors } = inspect(suite, sourceText);

		expect(errors).toEqual([]);
		expect(summary.outcomes).toContainEqual(
			expect.objectContaining({
				condition: expect.stringContaining("引数1 == 0"),
				status: "unknown",
			}),
		);
	},
	timeout,
);
