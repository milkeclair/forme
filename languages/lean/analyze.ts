import { join } from "node:path";
import type { Aggregation, Slot } from "../../tooling/policies/inventory";
import type { Fact } from "../../tooling/policies/subject";
import { capture } from "../../tooling/runtime/capture";

interface Binding {
	name: string;
	key: string;
	location: string;
	visible: boolean;
	refs: {
		targets: string[];
		calls: string[];
		values: string[];
		callable: boolean;
	};
	selections: string[];
	statements: number;
}

export interface FileReport {
	path: string;
	lines: number;
	imports: string[];
	helper: boolean;
	bindings: Binding[];
	output: {
		slots: Slot[];
		aggregates: Aggregation[];
		facts: Fact[];
	};
}

export const analyze = (project: string, names: string[]): FileReport[] => {
	const script = join(import.meta.dirname, "inspect.lean");
	const result = capture(["lake", "env", "lean", "--run", script, ...names], {
		cwd: project,
	});

	if (result.status !== 0) {
		throw Error(
			result.stderr.trim() ||
				result.stdout.trim() ||
				"Lean の解析に失敗しました。",
		);
	}

	const line = result.stdout.trimEnd().split("\n").at(-1);

	if (!line) {
		throw Error("Lean の解析結果が空です。");
	}

	return JSON.parse(line);
};
