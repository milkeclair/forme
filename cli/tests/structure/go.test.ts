import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { runProcess } from "../../../tests/run";

const partial = `package main
func existing(input Item) []Item{
 return []Item{input}
}
func unresolved(input Item) []Item{
 return []Item{input,{Color:color()}}
}
`;

const verify = (result: string) => {
	const { diagnostics, coverage } = JSON.parse(result);
	const names = diagnostics.map(({ rule }: { rule: string }) => rule);
	expect(
		names.filter((rule: string) => rule === "functions/mixedAggregation"),
	).toHaveLength(2);
	expect(names).toContain("modules/scatteredUse");

	const summary = coverage.find(
		(item: { rule: string }) => item.rule === "functions/mixedAggregation",
	);
	const outcomes = summary.outcomes.filter((item: { location: string }) =>
		item.location.startsWith("partial.go:"),
	);
	expect(outcomes.map((item: { status: string }) => item.status)).toEqual([
		"valid",
		"unknown",
	]);
};

test("Go の別名と append を解決し、独立した組の構造体フィールドを照合する", () => {
	const cwd = mkdtempSync(join(tmpdir(), "forme-go-structure-"));
	const write = (path: string, text: string) =>
		writeFileSync(join(cwd, path), text);

	try {
		write("go.mod", "module example.org/demo\n\ngo 1.23.0\n");
		write("forme.json", JSON.stringify({ go: { engines: ["analyzer"] } }));

		for (const theme of ["light", "dark"]) {
			mkdirSync(join(cwd, theme));

			for (const name of ["Button", "Dialog"]) {
				write(
					`${theme}/${name}.go`,
					`package ${theme}\nconst ${name} = "${theme}"\n`,
				);
			}
		}

		for (const name of ["Button", "Dialog"]) {
			write(
				`${name}.go`,
				`package main
import ("example.org/demo/light"; "example.org/demo/dark")
func ${name}() []Item { return []Item{{Color:light.${name}},{Color:dark.${name}}} }
`,
			);
		}

		write(
			"main.go",
			`package main
type Item struct {Color string; Later func() string}
func color() string{return "red"}
func list() []Item{
 original:=Button
 first:=original
 items:=append(first(),Dialog()...)
 return append(items,Item{Color:color()})
}
func alias() []Item{
 first:=Button
 items:=append(first(),Button()...)
 return append(items,Item{Color:color()})
}
func deferred() []Item{
 items:=append(Button(),Dialog()...)
 return append(items,Item{Later:func() string{return color()}})
}
func loop(values []string) []Item{
 var items []Item
 for range values{
  items=append(items,Button()...)
  items=append(items,Dialog()...)
  items=append(items,Item{Color:color()})
 }
 return items
}
func choose(flag bool) []Item{
 items:=[]Item{}
 if flag {items=append(items,Button()...)}else{items=append(items,Dialog()...)}
 return append(items,Item{Color:color()})
}
func main(){existing(Item{});unresolved(Item{});list();alias();deferred();loop(nil);choose(true)}
`,
		);
		write("partial.go", partial);

		const result = runProcess(
			["node", resolve("dist/forme.js"), "check", "go/analyzer", "--json"],
			{ cwd },
		);

		verify(result.stdout.toString());
	} finally {
		rmSync(cwd, { recursive: true, force: true });
	}
});
