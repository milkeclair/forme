import { capture } from "./capture";
import { executable } from "./executable";

export const invoke = (input: string) => {
	const result = capture([executable("policies"), "--explain"], { input });

	if (result.status !== 0) {
		throw Error(result.stderr.trim() || "規約の判定に失敗しました。");
	}

	return result.stdout;
};
