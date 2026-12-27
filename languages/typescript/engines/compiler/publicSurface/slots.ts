import type { Node } from "typescript/ast";
import * as is from "typescript/ast/is";
import type { Checker, Symbol as TsSymbol, Type } from "typescript/sync";
import type { Slot } from "../../../../../tooling/policies/inventory";
import type { FileIndex } from "../references/indexFile";
import { location } from "../references/location";
import { original } from "../references/original";
import { symbolsFor } from "../types/symbolsFor";

const slot = (node: Node) => {
	const parent = node.parent;

	if (is.isShorthandPropertyAssignment(parent) && parent.name === node) {
		return `field:${node.getText()}`;
	}

	if (
		is.isPropertyAssignment(parent) &&
		parent.initializer === node &&
		(is.isIdentifier(parent.name) || is.isStringLiteral(parent.name))
	) {
		return `field:${parent.name.text}`;
	}

	if (
		is.isJsxSelfClosingElement(parent) &&
		parent.tagName === node &&
		is.isJsxElement(parent.parent)
	) {
		const tag = parent.parent.openingElement.tagName;

		if (is.isIdentifier(tag) && /^[a-z]/.test(tag.text)) {
			return `jsx:${tag.text}`;
		}
	}
};

const shape = (checker: Checker, symbol: TsSymbol) => {
	const type = checker.getBaseTypeOfLiteralType(
		checker.getTypeOfSymbol(symbol),
	);
	const signatures = type.getCallSignatures();
	const [signature] = signatures;

	const unknown = (item: Type) => {
		return ["any", "never", "unknown"].includes(checker.typeToString(item));
	};

	if (!signature) {
		return unknown(type) ? undefined : `value:${type.id}`;
	}

	if (signatures.length > 1 || signature.getTypeParameters()?.length) {
		return;
	}

	const inputs = signature
		.getParameters()
		.map((param) => checker.getTypeOfSymbol(param));
	const result = checker.getReturnTypeOfSignature(signature);

	if (unknown(result) || inputs.some(unknown)) {
		return;
	}

	return `fn(${inputs.map((item) => item.id).join(",")}):${result.id}`;
};

export const slots = (
	index: Pick<FileIndex, "nodes" | "checker">,
	file: string,
) => {
	const output: Slot[] = [];
	const { checker } = index;
	const symbols = symbolsFor(checker);

	for (const node of index.nodes) {
		if (!is.isIdentifier(node)) {
			continue;
		}

		const use = slot(node);

		if (!use) {
			continue;
		}

		const ref = symbols.binding(node);
		const symbol = original(checker, ref);
		const decl = symbol?.valueDeclaration?.resolve();

		if (
			!symbol ||
			!decl ||
			decl.getSourceFile() === node.getSourceFile() ||
			!(is.isVariableDeclaration(decl) || is.isFunctionDeclaration(decl))
		) {
			continue;
		}

		const target = location(decl.name ?? decl).replace(/:\d+:\d+$/, "");
		const contract = shape(checker, symbol);

		if (contract) {
			output.push({ file, slot: use, shape: contract, target });
		}
	}

	return output;
};
