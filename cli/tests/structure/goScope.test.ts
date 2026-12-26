import { expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { runProcess } from "../../../tests/run";

const timeout = 30000;

test(
	"Goのテストで本番の生成関数を使っても集約と所有を検出する",
	() => {
		const cwd = mkdtempSync(join(tmpdir(), "forme-test-scope-"));
		const write = (file: string, source: string) =>
			writeFileSync(join(cwd, file), source);

		try {
			write("go.mod", "module example.org/sample\n\ngo 1.23.0\n");
			write("forme.json", JSON.stringify({ go: { engines: ["analyzer"] } }));
			write(
				"main.go",
				`package main
type Item struct{ Value int }
func first() Item{return Item{}}
func second() Item{return Item{}}
func amount() int{return 1}
func main(){}`,
			);
			write(
				"items_test.go",
				`package main
func items() []Item{return []Item{first(), second(), {Value:amount()}}}`,
			);

			for (const name of ["Load", "Save"]) {
				write(
					`${name}_test.go`,
					`package main
import "testing"
func Test${name}(t *testing.T){make${name}();check${name}()}`,
				);

				for (const prefix of ["make", "check"]) {
					write(
						`${prefix}${name}_test.go`,
						`package main
func ${prefix}${name}(){}`,
					);
				}
			}

			const result = runProcess(
				["node", resolve("dist/forme.js"), "check", "go/analyzer", "--json"],
				{ cwd },
			);
			const { diagnostics } = JSON.parse(result.stdout.toString());

			expect(diagnostics).toContainEqual(
				expect.objectContaining({
					rule: "functions/mixedAggregation",
					file: expect.stringContaining("items_test.go:"),
				}),
			);
			expect(diagnostics).toContainEqual(
				expect.objectContaining({ rule: "modules/mixedOwnership" }),
			);
		} finally {
			rmSync(cwd, { recursive: true, force: true });
		}
	},
	timeout,
);
