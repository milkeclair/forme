import { expect, test } from "bun:test";
import { project } from "./project";

test("識別子と呼び出しを抽出し、型引数やプロパティと値の変数を区別する", () => {
	const { logs } = project({
		"main.ts": `
 type ActiveURLParserOptions<T>={a:T};
 function update(id:number,isReady:boolean){return isReady?id:0;}
 const state=update(1,false);
 `,
	});

	expect(logs).toContain("naming/wordCount");
	expect(logs.match(/naming\/vagueName/g)).toHaveLength(1);
	expect(logs).toContain("functions/booleanArgument");
});

test("関数の前と連続した変数宣言に空行を挿入する", () => {
	const { source, code, logs } = project({
		"main.ts":
			"function first(){}\nfunction second(){}\nconst aa=1;\nconst bb=2;\nconst cc=3;\nconst dd=4;\nconst ee=5;\nconst ff=6;\n",
	});

	expect(code, logs).toBe(0);
	expect(source).toContain("\n\nfunction second");
	expect(source).toContain("\n\nconst ff");
});

test("名前を変えた実装を検出し、演算子の違いは残す", () => {
	const { logs } = project({
		"main.ts": `
 function add(value:number){const base=value+1;const total=base*2;return total;}

 function sum(cost:number){const net=cost+1;const gross=net*2;return gross;}

 function subtract(cost:number){const net=cost-1;const gross=net*2;return gross;}
 `,
	});

	expect(logs.match(/functions\/duplicateImplementation/g)).toHaveLength(1);
});

test("グループ指定がない場合も深い参照を検出する", () => {
	const { logs } = project({
		"main.ts": 'import "./ui/dialog/content";',
		"ui/dialog/content.ts": "export {};",
	});

	expect(logs).toContain("modules/privateImport");
});

test("無名引数と型パラメータ、座標を除いて1文字変数を指摘する", () => {
	const { logs } = project({
		"main.ts":
			"const pair=<T>(_:T,x:T,y:T)=>[x,y];const q=pair(0,1,2);console.log(q);",
	});

	expect(logs.match(/naming\/vagueName/g)).toHaveLength(1);
});

test("TSは実際の抑制コメントだけを検出し、文字列・説明・型検査の期待エラーを除く", () => {
	const result = project({
		"main.ts": `// @ts-nocheck
// biome-ignore-all lint: legacy
const text = "// @ts-ignore";
// explanation: biome-ignore
/* biome-ignore-start lint: legacy */
const template = \`// biome-ignore lint: legacy\`;
// @ts-expect-error
const bad: number = "wrong";
// @ts-ignore
export const value = 1; // biome-ignore lint: legacy
`,
	});
	const expected = 5;

	expect(result.logs.match(/comments\/noSuppression/g)).toHaveLength(expected);
});

test("TSでは終了するcaseの後にだけ空行を加える", () => {
	const source = `function run(kind: number){
 switch(kind){
 case 0:
 case 1: console.log(1);
 case 2: break;
 case 3: return;
 // keep
 case 4: throw Error();
 default: return;
 }
}
run(0);`;
	const expected = source
		.replace(" case 3:", "\n case 3:")
		.replace(" default:", "\n default:");

	const first = project({ "main.ts": source });
	const second = project({ "main.ts": first.source });

	expect(first.source).toBe(expected);
	expect(second.source).toBe(expected);
});
