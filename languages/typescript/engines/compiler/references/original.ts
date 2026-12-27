import * as is from "typescript/ast/is";
import type { Checker, Symbol as TsSymbol } from "typescript/sync";

const aliases = new WeakMap<TsSymbol, TsSymbol>();

export const original = (checker: Checker, symbol: TsSymbol | undefined) => {
	if (!symbol || symbol.valueDeclaration) {
		return symbol;
	}

	const declaration = symbol.declarations[0]?.resolve();

	if (
		!declaration ||
		is.isPartOfTypeOnlyImportOrExportDeclaration(declaration)
	) {
		return;
	}

	if (
		is.isImportSpecifier(declaration) ||
		is.isImportClause(declaration) ||
		is.isExportSpecifier(declaration) ||
		is.isExportAssignment(declaration)
	) {
		const cached = aliases.get(symbol);

		if (cached) {
			return cached;
		}

		const target = checker.getAliasedSymbol(symbol);
		aliases.set(symbol, target);

		return target;
	}
};
