import type {
	InterfaceDeclaration,
	TypeAliasDeclaration,
} from "typescript/ast";
import * as is from "typescript/ast/is";
import type { FileIndex } from "../references/indexFile";

type Definition = InterfaceDeclaration | TypeAliasDeclaration;

const properties = (index: Pick<FileIndex, "checker">, node: Definition) => {
	const members = is.isInterfaceDeclaration(node) ? node.members : undefined;
	const fields =
		is.isTypeAliasDeclaration(node) && is.isTypeLiteralNode(node.type)
			? node.type.members
			: members;

	if (!fields?.every(is.isPropertySignatureDeclaration)) {
		return;
	}

	const parameters =
		node.typeParameters?.map(
			(param) => index.checker.getTypeAtLocation(param.name).id,
		) ?? [];
	const result = new Set<string>();

	for (const field of fields) {
		const type = index.checker.getTypeAtLocation(field);
		const value = type.getCallSignatures().length
			? index.checker.typeToString(type)
			: type.id;
		const key = field.name.getText();
		const slot = parameters.indexOf(type.id);
		const modifiers = field.modifiers?.map((item) => item.getText()).join(" ");

		result.add(
			JSON.stringify([
				key,
				slot < 0 ? value : `type:${slot}`,
				!!field.postfixToken,
				modifiers,
			]),
		);
	}

	return result;
};

const internal = (node: Definition) => {
	if (node.modifiers?.some((item) => item.getText() === "export")) {
		return false;
	}

	return (
		!node.typeParameters?.some(
			(param) => param.constraint || param.defaultType,
		) && !(is.isInterfaceDeclaration(node) && node.heritageClauses)
	);
};

const collect = (index: FileIndex) => {
	const groups = new Map<string, Definition[]>();

	return index.source.statements.flatMap((node) => {
		if (
			!(is.isTypeAliasDeclaration(node) || is.isInterfaceDeclaration(node)) ||
			!internal(node)
		) {
			return [];
		}

		const fields = properties(index, node);

		if (!fields) {
			return [];
		}

		const key = JSON.stringify([
			node.typeParameters?.length,
			...[...fields].sort(),
		]);
		const duplicates = groups.get(key) ?? [];
		duplicates.push(node);
		groups.set(key, duplicates);

		return [{ node, fields, duplicates }];
	});
};

const cache = new WeakMap<FileIndex, ReturnType<typeof collect>>();

export const shapes = (index: FileIndex) => {
	const saved = cache.get(index);

	if (saved) {
		return saved;
	}

	const entries = collect(index);
	cache.set(index, entries);

	return entries;
};
