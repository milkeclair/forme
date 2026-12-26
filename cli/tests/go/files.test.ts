import { expect, test } from "bun:test";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { goProject } from "./project";

const { cwd, project, source, config, run } = goProject();
const timeout = 30000;

test(
	"Goの型引数付き呼び出しを追い、同じ受け手と相互再帰を区別する",
	() => {
		writeFileSync(project, "module example.org/files\n\ngo 1.23.0\n");
		writeFileSync(config, JSON.stringify({ go: { engines: ["analyzer"] } }));
		writeFileSync(
			source,
			`package main
func main(){ middle[int](); bottom() }
func bottom(){}
func recurse(){ again() }
func finish(){ recurse() }
func read(){ store{}.load() }
func write(){ new(store).save() }
`,
		);
		writeFileSync(
			join(cwd, "steps.go"),
			`package main
func middle[T any](){ bottom() }
func again(){ finish() }
type store struct{}
func (store) load(){ decode() }
func (*store) save(){ encode() }
func decode(){}
func encode(){}
`,
		);

		const result = run("check", "--json");
		const { diagnostics } = JSON.parse(result.stdout.toString());
		const issues = diagnostics.filter((item: { rule: string }) =>
			item.rule.startsWith("files/mixed"),
		);

		expect(issues).toHaveLength(1);
		expect(issues[0]).toMatchObject({
			file: "main.go",
			rule: "files/mixedLevels",
		});
		expect(issues[0].message).toContain("main → middle → bottom");
	},
	timeout,
);

test(
	"Goで末尾のerrorを除いた戻り値と変換元の型をLeanで判定する",
	() => {
		writeFileSync(project, "module example.org/output\n\ngo 1.23.0\n");
		writeFileSync(config, JSON.stringify({ go: { engines: ["analyzer"] } }));
		writeFileSync(join(cwd, "steps.go"), "package main\n");
		writeFileSync(
			source,
			`package main
type origin struct { price, tax, count int }
type target struct { price, tax, count int }
type alias = int
// Deprecated: use current.
func old() {}
func current() (int,int,error){ return 1,2,nil }
//nolint:unused
func many() (int,int,int,error){ return 1,2,3,nil }
func main(){
 old()
 _ = target(origin{})
 current()
 many()
}
`,
		);

		const result = run("check", "--json");
		const { diagnostics } = JSON.parse(result.stdout.toString());
		const rules = diagnostics.map((item: { rule: string }) => item.rule);

		expect(
			rules.filter((rule: string) => rule === "functions/returnCount"),
		).toHaveLength(1);
		expect(rules).toContain("types/duplicateShape");
		expect(rules).toContain("types/redundantAlias");
		expect(rules).toContain("deprecated/api");
		expect(rules).toContain("comments/noSuppression");
	},
	timeout,
);
