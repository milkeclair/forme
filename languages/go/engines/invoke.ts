import { execFileSync } from "node:child_process";
import { delimiter, join } from "node:path";
import { capture } from "../../../tooling/runtime/capture";
import { executable } from "../../../tooling/runtime/executable";

export const invoke = (
	cwd: string,
	request: { input: unknown; args?: string[] },
) => {
	// go/packages は標準ライブラリの言語版を調べるときだけモジュールの自動選択を無効にする。
	const root = execFileSync("go", ["env", "GOROOT"], {
		encoding: "utf8",
		cwd,
	}).trim();
	const path = [join(root, "bin"), process.env.PATH].join(delimiter);

	const result = capture([executable("analyzer"), ...(request.args ?? [])], {
		cwd,
		env: { ...process.env, PATH: path, GOTOOLCHAIN: "local" },
		input: JSON.stringify(request.input),
	});

	if (result.status !== 0) {
		throw Error(result.stderr.trim() || "Go の解析に失敗しました。");
	}

	return result.stdout;
};
