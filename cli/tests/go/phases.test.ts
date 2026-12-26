import { expect, test } from "bun:test";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { goProject } from "./project";

const { cwd, project, source, config, run } = goProject();
const timeout = 30000;
const input = `package main

import "testing"

func TestDouble(t *testing.T) {
 value := 3
 result, err := double(value)
 if err != nil {
  t.Fatal(err)
 }
 if result != 6 {
  t.Fatal(result)
 }
 if result < 0 {
  t.Error(result)
 }
}
`;

test(
	"Goの実行結果に続くエラー処理を保ち、準備と検証を区切る",
	() => {
		const path = join(cwd, "main_test.go");
		writeFileSync(project, "module example.org/phases\n\ngo 1.23.0\n");
		writeFileSync(
			source,
			"package main\nfunc main(){}\nfunc double(n int)(int,error){return n+n,nil}\n",
		);
		writeFileSync(config, JSON.stringify({ go: { engines: ["analyzer"] } }));
		writeFileSync(path, input);
		const fixed = input
			.replace(" result,", "\n result,")
			.replace(" if result !=", "\n if result !=");

		const initial = run("check", "--json");
		const { diagnostics } = JSON.parse(initial.stdout.toString());

		expect(
			diagnostics.filter(
				(issue: { rule: string }) => issue.rule === "spacing/testPhases",
			),
		).toHaveLength(2);

		for (const pass of ["--write", "--write"]) {
			run("check", pass);
			expect(readFileSync(path, "utf8")).toBe(fixed);
		}
	},
	timeout,
);

const nested = `package main

import "testing"

func verify(n int) {}

func save(n int) {}

func scenario(name string, body func()) { body() }

func TestCases(t *testing.T) {
 t.Run("first",func(t *testing.T){
  path := compute(1)
  save(path)
  result := compute(2)
  value := result+1
  t.Log(value)
  verify(value)
 })
 scenario("second",func(){
  left := compute(1)
  right := compute(2)
  verify(left+right)
 })
}
func TestComments(t *testing.T) {
 result := compute(1)
 // preserve this comment
 t.Log(result)
}
`;

test(
	"独自のサブテストとログ出力を識別し、準備中の書き込みと連続する処理は保つ",
	() => {
		const path = join(cwd, "main_test.go");
		writeFileSync(project, "module example.org/phases\n\ngo 1.23.0\n");
		writeFileSync(
			source,
			"package main\nfunc main(){}\nfunc compute(n int)int{return n}\n",
		);
		writeFileSync(config, JSON.stringify({ go: { engines: ["analyzer"] } }));
		writeFileSync(path, nested);
		const expected = nested
			.replace("  result :=", "\n  result :=")
			.replace("  t.Log(value)", "\n  t.Log(value)")
			.replace(' scenario("second', '\n scenario("second')
			.replace("  verify(left", "\n  verify(left")
			.replace("func TestComments", "\nfunc TestComments");

		const initial = run("check", "--json");
		const { diagnostics, coverage } = JSON.parse(initial.stdout.toString());

		expect(
			diagnostics.filter(
				(item: { rule: string }) => item.rule === "spacing/betweenTestCases",
			),
		).toHaveLength(2);
		expect(
			coverage.find(
				(item: { rule: string }) => item.rule === "spacing/testPhases",
			).unknown.length,
		).toBeGreaterThan(0);

		for (const pass of ["--write", "--write"]) {
			run("check", pass);
			expect(readFileSync(path, "utf8")).toBe(expected);
		}
	},
	timeout,
);

const missingGaps = 3;

const table = `package main

import "testing"

func TestTable(t *testing.T) {
 cases := []struct{name string; input, want int}{
  {"zero",0,0},
  {"one",1,2},
 }

 for _, tt := range cases {
  t.Run(tt.name, func(t *testing.T) {
   input := tt.input
   got := double(input)
   if got != tt.want {
    t.Errorf("got %d", got)
   }
  })
 }

 for _, tt := range cases {
  got := double(tt.input)
  if got != tt.want {
   t.Error(tt.name)
  }
 }
}
`;

test(
	"テーブルの各行はそのままに、サブテストとループ直下のAAAを区切る",
	() => {
		const path = join(cwd, "main_test.go");
		writeFileSync(project, "module example.org/phases\n\ngo 1.23.0\n");
		writeFileSync(
			source,
			"package main\nfunc main(){}\nfunc double(n int)int{return n+n}\n",
		);
		writeFileSync(config, JSON.stringify({ go: { engines: ["analyzer"] } }));
		writeFileSync(path, table);
		const expected = table
			.replace("   got :=", "\n   got :=")
			.replaceAll(/^( +)if got/gm, "\n$1if got");

		const initial = run("check", "--json");
		const { diagnostics } = JSON.parse(initial.stdout.toString());

		expect(
			diagnostics.filter(
				(item: { rule: string }) => item.rule === "spacing/testPhases",
			),
		).toHaveLength(missingGaps);

		for (const pass of ["--write", "--write"]) {
			run("check", pass);
			expect(readFileSync(path, "utf8")).toBe(expected);
		}
	},
	timeout,
);
