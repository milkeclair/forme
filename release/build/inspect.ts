import { readFileSync, writeFileSync } from "node:fs";

// プロジェクト側の Lean で実行できるよう、配布時だけ単一のスクリプトにまとめる。
const files = [
	"source/model",
	"source/bindings",
	"source/proofs",
	"source/trust",
	"source/spacing",
	"source/signatures",
	"source/syntaxChecks",
	"shapes",
	"branches",
	"collections",
	"functions",
	"project",
	"main",
];

const sources = files.map((name) => {
	const file = `languages/lean/analyzer/${name}.lean`;

	return readFileSync(file, "utf8").replace(/^import (?!Lean\.).+$/gm, "");
});

writeFileSync("dist/inspect.lean", sources.join("\n"));
