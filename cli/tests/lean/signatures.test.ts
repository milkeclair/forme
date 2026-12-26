import { expect, test } from "bun:test";
import { rmSync } from "node:fs";
import { project } from "./project";

const timeout = 120_000;
test(
	"LeanのBool、引数のラムダ、直積、linter無効化を構文と型で判別する",
	() => {
		const { cwd, write, run } = project();

		try {
			write("forme.json", JSON.stringify({ lean: {} }));
			write(
				"Demo.lean",
				`set_option linter.unusedVariables false

def limits (enabled : Bool) : Nat × Nat × Nat :=
  let ready := !enabled
  (1, 2, 3)

def valid (isReady : Bool) : Nat × (Nat × Nat) :=
  let hasItem := !isReady
  (1, 2, 3)

def nest (xs : List Nat) :=
  xs.map fun x => xs.map (fun y => xs.map fun z => x+y+z)

def curried := fun x : Nat => fun y : Nat => fun z : Nat => x + y + z

theorem accepted (flag : Bool) : flag = flag := by
  rfl
`,
			);

			const result = run("check", "lean", "--json");
			const { diagnostics } = JSON.parse(result.stdout.toString());
			const hits = (rule: string) =>
				diagnostics
					.filter((item: { rule: string }) => item.rule === rule)
					.map((item: { file: string }) => item.file);

			expect(hits("comments/noSuppression")).toEqual(["Demo.lean:1:1"]);
			expect(hits("naming/booleanPrefix")).toEqual([
				"Demo.lean:3:13",
				"Demo.lean:4:7",
			]);
			expect(hits("functions/returnCount")).toEqual(["Demo.lean:3:31"]);
			expect(hits("functions/nesting")).toEqual(["Demo.lean:12:43"]);
		} finally {
			rmSync(cwd, { recursive: true, force: true });
		}
	},
	timeout,
);
