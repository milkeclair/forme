import { expect, test } from "bun:test";
import { project } from "./compiler/project";

const declarations = `
declare module "bun:test" {
 export function test(title: string, body: () => void, timeout?:number): void;
 export namespace test {
  function each<T>(rows:T[]):(title:string, body:(row:T)=>void)=>void;
 }
 export function expect<T>(value:T): { toBe(expected:T):void; toThrow():void };
}
`;

const inspect = (body: string) => {
	const { logs, code } = project(
		{
			"main.ts": `
  export const adult = (age:number) => age >= 18;
  export const purchase = (age:number) => {
   if (!adult(age)) throw Error("age");
   return "ok";
  };
  `,
			"test.d.ts": declarations,
			"age.test.ts": `
   import {test, expect as verify} from "bun:test";
   import {adult as allowed, purchase} from "./main";
   ${body}
  `,
		},
		{ publicEntries: ["main.ts"] },
	);

	return { logs, code };
};

test("テーブルの各行と同じ呼び出しに対する検証を対応付ける", () => {
	const { logs, code } = inspect(`
 test.each([{age:17,ok:false},{age:18,ok:true},{age:19,ok:true}])("age",({age,ok})=>{
  const result=allowed(age);
  verify(result).toBe(ok);
 });
 `);

	expect(code, logs).toBe(0);
});

test("境界値の呼び出しを他の入力の検証で補わない", () => {
	const { logs } = inspect(`
 test("age",()=>{
  verify(allowed(17)).toBe(false);
  console.log(allowed(18));
  verify(allowed(19)).toBe(true);
 });
 `);

	expect(logs).toContain("tests/pathCoverage");
	expect(logs).toContain("引数1 == 18");
	expect(logs).not.toContain("引数1 > 18");
});

test("例外と戻り値で判定結果を識別できる呼び出し元の検証を認める", () => {
	const { logs, code } = inspect(`
 test("age",()=>{
  verify(()=>purchase(17)).toThrow();
  verify(purchase(18)).toBe("ok");
  verify(purchase(19)).toBe("ok");
 },1000);
 `);

	expect(code, logs).toBe(0);
});

test("条件式の両方が成人でも未成年の検証は必要になる", () => {
	const { logs } = inspect(`
 declare const flag:boolean;
 test("age",()=> {
  const age=flag?18:19;
  verify(allowed(age)).toBe(true);
 });
 `);

	expect(logs).toContain("引数1 < 18");
	expect(logs).not.toContain("引数1 == 18");
	expect(logs).not.toContain("引数1 > 18");
});

test("使わない戻り値、ログ出力、失敗を握りつぶす比較は検証扱いにしない", () => {
	const { logs } = inspect(`
 test("age",()=>{
   const discarded=allowed(17);
   const age=allowed(18);
   console.log(age);
   try { verify(allowed(19)).toBe(true); } catch {}
 });
 `);

	expect(logs).toContain("引数1 < 18");
	expect(logs).toContain("引数1 == 18");
	expect(logs).toContain("引数1 > 18");
});

test("短絡条件の後半で結果が決まる入力を前半の境界値に使わない", () => {
	const { logs } = project({
		"test.d.ts": declarations,
		"main.ts":
			"export const access=(age:number,member:boolean)=>age>=18 && member;",
		"access.test.ts": `
   import {test, expect} from "bun:test";
   import {access} from "./main";
   test("access",()=>{
    expect(access(17,true)).toBe(false);
    expect(access(18,false)).toBe(false);
    expect(access(19,true)).toBe(true);
   });
  `,
	});

	expect(logs).toContain("tests/pathCoverage");
	expect(logs).toContain("引数1 == 18");
	expect(logs).not.toContain("引数1 > 18");
});

test("例外と戻り値を区別し、小数の境界で誤った期待値を検出する", () => {
	const { logs } = project({
		"test.d.ts": declarations,
		"main.ts": `
   export const amount=(value:number)=>{
    if(value<1.5)throw Error();
    return value;
   };
  `,
		"amount.test.ts": `
   import {test, expect} from "bun:test";
   import {amount} from "./main";
   test("amount",()=>{
    expect(()=>amount(1)).toThrow();
    expect(amount(1.5)).toBe(2);
    expect(amount(2)).toBe(2);
   });
  `,
	});

	expect(logs).toContain("tests/pathCoverage");
	expect(logs).toContain("引数1 == 1.5");
	expect(logs).not.toContain("引数1 > 1.5");
	expect(logs).not.toContain("引数1 < 1.5");
});

test("同じ引数の別プロパティで覆われる境界値を区別する", () => {
	const { logs } = project(
		{
			"test.d.ts": declarations,
			"main.ts": `
   type Input = { enabled: boolean; age: number };
   export const access=(user:Input)=>user.enabled && user.age >= 18;
  `,
			"access.test.ts": `
   import {test,expect} from "bun:test";
   import {access} from "./main";
   test("access",()=>{
    expect(access({enabled:true,age:17})).toBe(false);
    expect(access({enabled:false,age:18})).toBe(false);
    expect(access({enabled:true,age:19})).toBe(true);
   });
  `,
		},
		{ publicEntries: ["main.ts"] },
	);

	expect(logs).toContain("tests/pathCoverage");
	expect(logs).toContain("age == 18");
	expect(logs).not.toContain("age > 18");
});

test("入れ子のオブジェクトが null のテスト不足を隠さない", () => {
	const { logs } = project(
		{
			"test.d.ts": declarations,
			"main.ts": "export const present=(value:unknown)=>value!==null;",
			"config.test.ts": `
   import {test,expect} from "bun:test";
   import {present} from "./main";
   test("object",()=>expect(present({nested:{}})).toBe(true));
  `,
		},
		{ publicEntries: ["main.ts"] },
	);

	expect(logs).toContain("tests/pathCoverage");
	expect(logs).toContain("!(引数1 != null)");
});
