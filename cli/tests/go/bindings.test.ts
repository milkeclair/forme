import { expect, test } from "bun:test";
import { readFileSync, writeFileSync } from "node:fs";
import { goProject } from "./project";

const { project, config, source, run } = goProject();
const timeout = 30000;

const prepare = (body: string) => {
	writeFileSync(project, "module example.org/bindings\n\ngo 1.27.0\n");
	writeFileSync(config, JSON.stringify({ go: { engines: ["analyzer"] } }));
	writeFileSync(source, body);
};

test(
	"Goのbool変数と非公開関数の引数を検査し、2値取得のokと公開引数を保つ",
	() => {
		prepare(`package main

func Exported(enabled bool) {}

func pair() (int,bool){ return 1,true }

func use(ready bool) {
 enabled:=true
 var isAvailable bool
 cache:=map[string]int{}
 if _,ok:=cache[""];ok{}
 if _,ok:=any(0).(int);ok{}
 if _,ok:=<-make(chan int);ok{}
 _,ok:=pair()
 println(ready,enabled,isAvailable,ok)
}

func main(){use(false)}
`);

		const result = run("check", "--json");
		const { diagnostics } = JSON.parse(result.stdout.toString());
		const flags = diagnostics.filter(
			(item: { rule: string }) => item.rule === "naming/booleanPrefix",
		);

		expect(flags.map((item: { file: string }) => item.file)).toEqual([
			"main.go:7:10",
			"main.go:8:2",
			"main.go:14:4",
		]);
	},
	timeout,
);

test(
	"Goの匿名構造体は宣言行ではなく最上位の項目を数える",
	() => {
		prepare(`package main

func save(value struct{ A,B,C,D,E string }) {}
func read() struct{ A,B,C,D int } {panic("unused")}
func main(){}
`);

		const result = run("check", "--json");
		const { diagnostics } = JSON.parse(result.stdout.toString());

		expect(
			diagnostics.filter(
				(item: { rule: string }) => item.rule === "types/inlineObject",
			),
		).toEqual([expect.objectContaining({ file: "main.go:3:17" })]);
	},
	timeout,
);

test(
	"Goのswitch・型switch・selectの境界を直し、コメント・fallthrough・空の節を保つ",
	() => {
		const code = `package main

func main(){
 switch 1 {
 case 0:
 case 1: fallthrough
 case 2: println(2)
 case 3: println(3)
 // keep
 default:
 }
 switch any(0).(type) {
 case int: println(1)
 default: println(2)
 }
 select {
 case <-make(chan int): println(3)
 default: println(4)
 }
}
`;
		prepare(code);
		const expected = code
			.replace(" case 3:", "\n case 3:")
			.replaceAll(" default: println", "\n default: println");

		for (const pass of ["--write", "--write"]) {
			run("check", pass);
			expect(readFileSync(source, "utf8")).toBe(expected);
		}
	},
	timeout,
);
