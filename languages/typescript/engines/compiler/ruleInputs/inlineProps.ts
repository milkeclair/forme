import type { Node, TypeElement } from "typescript/ast";
import * as is from "typescript/ast/is";
import type { Fact } from "../../../../../tooling/policies/subject";
import type { Graph } from "../graph/inspect";
import { functions } from "../references/functions";
import type { FileIndex } from "../references/indexFile";
import { location } from "../references/location";
import { shapes } from "../types/shapes";

const simple = (field: TypeElement) => {
	if (!is.isPropertySignatureDeclaration(field) || !field.type) {
		return false;
	}

	const type = field.type;

	if (is.isFunctionTypeNode(type)) {
		return (
			type.parameters.length <= 1 &&
			!type.typeParameters &&
			!is.isTypeLiteralNode(type.type)
		);
	}

	return (
		!is.isUnionTypeNode(type) &&
		!is.isIntersectionTypeNode(type) &&
		!is.isTypeLiteralNode(type)
	);
};

const render = (node: Node): boolean => {
	if (
		is.isJsxElement(node) ||
		is.isJsxSelfClosingElement(node) ||
		is.isJsxFragment(node)
	) {
		return true;
	}

	if (is.isFunctionLike(node)) {
		return false;
	}

	return !!node.forEachChild((child) => render(child) || undefined);
};

const componentTypes = (index: Pick<FileIndex, "nodes">) => {
	const result = new Set<Node>();

	for (const fn of functions(index)) {
		if (!fn.body || !render(fn.body)) {
			continue;
		}

		const type = fn.parameters[0]?.type;

		if (type && is.isTypeReferenceNode(type)) {
			result.add(type.typeName);
		}
	}

	return result;
};

const fields = (node: Node) => {
	if (is.isInterfaceDeclaration(node) && !node.heritageClauses) {
		return node.members;
	}

	if (is.isTypeAliasDeclaration(node) && is.isTypeLiteralNode(node.type)) {
		return node.type.members;
	}
};

const inspect = (index: FileIndex, used: Set<string>): Fact[] => {
	const props = componentTypes(index);
	const repeated = new Set(
		shapes(index)
			.filter((item) => item.duplicates.length > 1)
			.map((item) => item.node),
	);

	return index.source.statements.flatMap((node) => {
		if (
			!(is.isTypeAliasDeclaration(node) || is.isInterfaceDeclaration(node)) ||
			node.typeParameters ||
			used.has(node.name.text)
		) {
			return [];
		}

		const items = fields(node);

		if (!items?.length || !items.every(simple)) {
			return [];
		}

		const refs = index.uses(node.name);

		if (refs.length !== 1 || !props.has(refs[0])) {
			return [];
		}

		return [
			{
				file: location(node),
				subject: {
					kind: "props",
					name: node.name.text,
					properties: items.length,
					repeated: repeated.has(node),
				},
			},
		];
	});
};

export const inlineProps = (graph: Omit<Graph, "project">) => {
	return [...graph.modules].flatMap(([file, { index, isGenerated }]) => {
		if (!file.endsWith("tsx") || isGenerated) {
			return [];
		}

		const used = new Set([
			...(graph.production.references.get(file) ?? []),
			...(graph.tests.references.get(file) ?? []),
		]);

		if (graph.roots.published.has(file)) {
			index.checker
				.getSymbolOfSourceFile(index.source.fileName)
				?.getExports()
				.forEach((field) => {
					used.add(field.name);
				});
		}

		return used.has("*") ? [] : inspect(index, used);
	});
};
