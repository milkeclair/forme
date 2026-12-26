import { expect, test } from "bun:test";
import { readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { project } from "./project";

const timeout = 120_000;

test(
	"Lean 単独で導入し、未 import のモジュールとキャッシュ済みの sorry も検査する",
	() => {
		const { cwd, run, write } = project();

		try {
			expect(run("add", "lean").exitCode).toBe(0);
			const source = "theorem unfinished : True := by sorry\n";
			write("Demo/Proof.lean", source);

			for (const args of [[], ["lean/lake", "--write"]]) {
				const result = run("check", "--json", ...args);
				expect(result.exitCode).toBe(1);
				expect(JSON.parse(result.stdout.toString()).diagnostics).toEqual([
					expect.objectContaining({
						language: "lean",
						rule: "lean/sorry",
						file: "Demo/Proof.lean:1:8",
						level: "error",
						why: expect.stringContaining("証明"),
					}),
				]);
			}

			expect(readFileSync(join(cwd, "Demo/Proof.lean"), "utf8")).toBe(source);
			write("Demo/Proof.lean", "theorem finished : True := by trivial\n");

			const clean = run("check", "lean");

			expect(clean.exitCode, clean.stderr.toString()).toBe(0);
		} finally {
			rmSync(cwd, { recursive: true, force: true });
		}
	},
	timeout,
);

test(
	"通常は無効な名前空間の重複検査も有効にし、型エラーと区別する",
	() => {
		const { cwd, run, write } = project();

		try {
			expect(run("add", "lean/lake").exitCode).toBe(0);
			write(
				"Demo.lean",
				"namespace A\nnamespace A\ndef sample := 1\nend A\nend A\n",
			);

			const lint = run("check", "lean");

			expect(lint.exitCode).toBe(1);
			expect(lint.stderr.toString()).toContain("lean/lint");
			write("Demo/Import.lean", "import Demo\n");
			write("Demo.lean", "def sample : Nat := true\n");

			const build = run("check");

			expect(build.exitCode).toBe(1);
			expect(build.stderr.toString().match(/lean\/build/g)).toHaveLength(1);
		} finally {
			rmSync(cwd, { recursive: true, force: true });
		}
	},
	timeout,
);

test(
	"未使用の公理、別モジュール経由の証明、標準公理だけの証明を区別する",
	() => {
		const { cwd, run, write } = project();
		try {
			write("forme.json", JSON.stringify({ lean: {} }));
			write(
				"Demo/Assumed.lean",
				`axiom premise : False

axiom unused : True

theorem indirect : False := premise
`,
			);
			write(
				"Demo.lean",
				`import Demo.Assumed

theorem claim : True := False.elim indirect

theorem standard (a b : Prop) (h : a ↔ b) : a = b := propext h
`,
			);

			const result = run("check", "lean", "--json");
			const { diagnostics } = JSON.parse(result.stdout.toString());
			const hits = (name: string) =>
				diagnostics
					.filter((item: { rule: string }) => item.rule === name)
					.map((item: { file: string }) => item.file);

			expect(hits("proofs/noAxiom")).toEqual([
				"Demo/Assumed.lean:1:7",
				"Demo/Assumed.lean:3:7",
			]);
			expect(hits("proofs/trustedAxioms").sort()).toEqual([
				"Demo.lean:3:9",
				"Demo/Assumed.lean:5:9",
			]);
			expect(result.stdout.toString()).toContain("premise");
		} finally {
			rmSync(cwd, { recursive: true, force: true });
		}
	},
	timeout,
);
