import { createRequire } from "node:module";
import { resolve } from "node:path";
import type { Finding } from "../../../../tooling/diagnostics/report";
import { capture } from "../../../../tooling/runtime/capture";

import { configure } from "./configure";

interface Diagnostic {
	severity: string;
	category?: string;
	message: string;
	location?: { path?: string; start?: { line: number; column: number } };
}
interface Output {
	diagnostics: Diagnostic[];
	summary: { errors: number; diagnosticsNotPrinted: number };
}

const finding = (diagnostic: Diagnostic): Finding => {
	const { category, message, severity, location } = diagnostic;
	// Biome はすべてのプラグイン診断に同じカテゴリを返す。
	const match =
		category === "plugin" ? /^\[([\w/]+)\] /.exec(message) : undefined;
	const start = location?.start;
	const position = start?.line ? `:${start.line}:${start.column}` : "";

	return {
		file: (location?.path ?? "biome") + position,
		rule: match?.[1] ?? category ?? "biome",
		message: message.slice(match?.[0].length ?? 0),
		details: {
			info:
				severity === "info" ||
				severity === "information" ||
				severity === "hint",
		},
	};
};

export const biome = (options: { write: boolean }, outputs: string[]) => {
	const local = createRequire(resolve("package.json"));
	const executable = local.resolve("@biomejs/biome/bin/biome");
	const args = ["check", "--reporter=json", "--max-diagnostics=none", "."];

	if (options.write) {
		args.push("--write");
	}

	const result = configure(outputs, (extra) =>
		capture([process.execPath, executable, ...args, ...extra]),
	);

	if (!result.stdout.trim()) {
		throw Error(result.stderr || "Biome を実行できません。");
	}

	const { diagnostics, summary }: Output = JSON.parse(result.stdout);

	if (
		summary.diagnosticsNotPrinted ||
		(result.status !== 0 && !summary.errors)
	) {
		throw Error(result.stderr || "Biome の診断を取得できません。");
	}

	return diagnostics.map(finding);
};
