import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Finding } from "../../tooling/diagnostics/report";

const format = (text: string, changes: Map<number, boolean>) => {
	const newline = text.includes("\r\n") ? "\r\n" : "\n";
	const lines = text.split(newline);

	for (const [position, remove] of [...changes].sort(
		([left], [right]) => right - left,
	)) {
		const index = position - 1;

		if (remove && lines[index]?.trim() === "") {
			lines.splice(index, 1);
		} else if (!remove) {
			lines.splice(index, 0, "");
		}
	}

	return lines.join(newline);
};

export const writeSpacing = (
	{ project, names }: { project: string; names: string[] },
	issues: Finding[],
) => {
	const allowed = new Set(
		names.map((name) => `${name.replaceAll(".", "/")}.lean`),
	);
	const edits = new Map<string, Map<number, boolean>>();

	for (const { file, edit } of issues) {
		if (!edit) {
			continue;
		}

		const modulePath = file.replace(/:\d+:\d+$/, "");

		if (!allowed.has(modulePath)) {
			throw Error("Lean の修正対象が不正です。");
		}

		const path = join(project, modulePath);
		const changes = edits.get(path) ?? new Map<number, boolean>();
		changes.set(edit.line, edit.remove);
		edits.set(path, changes);
	}

	const originals = new Map<string, string>();

	for (const [path, changes] of edits) {
		const text = readFileSync(path, "utf8");
		originals.set(path, text);
		writeFileSync(path, format(text, changes));
	}

	return originals;
};
