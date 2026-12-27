import type { Node } from "typescript/ast";
import * as is from "typescript/ast/is";
import type { Symbol as TsSymbol } from "typescript/sync";
import { perChecker } from "./perChecker";

export const symbolsFor = perChecker((checker) => {
	const symbols = new WeakMap<Node, TsSymbol | undefined>();
	const values = new WeakMap<Node, TsSymbol | undefined>();

	const resolve = (nodes: Node[]) => {
		if (!nodes.length) {
			return;
		}

		const batch = checker.getSymbolAtLocation(nodes);

		for (const [offset, node] of nodes.entries()) {
			symbols.set(node, batch[offset]);
		}
	};

	const at = (node: Node) => {
		if (!symbols.has(node)) {
			symbols.set(node, checker.getSymbolAtLocation(node));
		}

		return symbols.get(node);
	};

	// 省略記法のプロパティと、その値を提供する変数は別のシンボル。
	const binding = (node: Node) => {
		const parent = node.parent;

		if (!is.isShorthandPropertyAssignment(parent)) {
			return at(node);
		}

		if (!values.has(parent)) {
			values.set(parent, checker.getShorthandAssignmentValueSymbol(parent));
		}

		return values.get(parent);
	};

	return { resolve, at, binding };
});
