import { relative } from "node:path";
import type { Program } from "typescript/sync";
import { generated } from "../../../../../tooling/policies/generated";
import { type FileIndex, indexFile } from "../references/indexFile";
import { moduleExports } from "../types/moduleExports";
import { imports } from "./imports";

interface Edge {
	target: string;
	names: string[];
	typeOnly?: boolean;
}

export interface Module {
	index: FileIndex;
	isGenerated: boolean;
	exports: string[];
	edges: Edge[];
	packages: Set<string>;
}

const inspect = (
	program: Program,
	input: { file: string; outputs: string[] },
): Module => {
	const { file, outputs } = input;
	const source = program.getSourceFile(file);

	if (!source) {
		throw Error(`ソースを取得できません。 ${file}`);
	}

	const isGenerated = generated(file, outputs);
	const checker = program.getProject().checker;
	const exported = moduleExports(checker)(source)
		.filter(
			(item) =>
				!isGenerated ||
				(!!item.valueDeclaration &&
					checker.getTypeOfSymbol(item).getCallSignatures().length > 0),
		)
		.map((item) => item.name);

	const edges: Edge[] = [];
	const packages = new Set<string>();

	const index = indexFile(source, { checker, outputs, isGenerated });

	for (const link of imports(index)) {
		const resolved = program.getResolvedModuleFromModuleSpecifier(
			link.source,
			file,
		);

		if (!resolved || resolved.isExternalLibraryImport) {
			packages.add(link.source.text);
		} else {
			edges.push({
				target: relative(process.cwd(), resolved.resolvedFileName),
				names: link.names,
				typeOnly: link.typeOnly,
			});
		}
	}

	return { index, isGenerated, exports: exported, edges, packages };
};

export const build = (program: Program, outputs: string[]) => {
	const modules = new Map<string, Module>();

	for (const file of program.getSourceFileNames()) {
		const name = relative(process.cwd(), file);

		if (
			name.startsWith("../") ||
			name.includes("node_modules/") ||
			!/\.[cm]?[jt]sx?$/.test(name) ||
			/\.d\.[cm]?ts$/.test(name)
		) {
			continue;
		}

		modules.set(name, inspect(program, { file, outputs }));
	}

	return modules;
};
