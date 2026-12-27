import type { SourceFile } from "typescript/ast";
import type { Symbol as TsSymbol } from "typescript/sync";
import { perChecker } from "./perChecker";

export const moduleExports = perChecker((checker) => {
	const modules = new WeakMap<SourceFile, readonly TsSymbol[]>();

	return (source: SourceFile) => {
		const cached = modules.get(source);

		if (cached) {
			return cached;
		}

		const symbol = checker.getSymbolOfSourceFile(source.fileName);
		const fields = symbol ? checker.getExportsOfModule(symbol) : [];
		modules.set(source, fields);

		return fields;
	};
});
