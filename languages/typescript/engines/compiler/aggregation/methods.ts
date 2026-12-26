import type { CallExpression, Node } from "typescript/ast";
import * as is from "typescript/ast/is";
import type { Checker } from "typescript/sync";
import { unwrap } from "../references/unwrap";
import { alternatives } from "./paths/alternatives";
import { empty } from "./paths/empty";
import { sequence, type Visit } from "./paths/sequence";
import { unknown } from "./paths/unknown";
import { source } from "./producer";
import { unresolved } from "./unresolved";

interface Context {
	checker: Checker;
	visit: Visit;
}

const returned = (node: Node): Node[] | undefined => {
	if (is.isReturnStatement(node) && node.expression) {
		return [node.expression];
	}

	if (is.isThrowStatement(node)) {
		return [];
	}

	if (is.isBlock(node)) {
		return callbackBody(node);
	}
};

const callbackBody = (body: Node): Node[] | undefined => {
	if (!is.isBlock(body)) {
		return [body];
	}

	const values: Node[] = [];

	for (const statement of body.statements) {
		if (is.isVariableStatement(statement)) {
			continue;
		}

		if (is.isIfStatement(statement) && !statement.elseStatement) {
			const exit = returned(statement.thenStatement);

			if (!exit) {
				return;
			}

			values.push(...exit);
			continue;
		}

		const last = returned(statement);

		return last && [...values, ...last];
	}
};

const transform = (call: CallExpression, ctx: Context) => {
	const callback = call.arguments[0];
	const value = ctx.checker.getTypeAtLocation(call).getNumberIndexType();

	if (!callback) {
		return unknown("変換関数がありません。");
	}

	if (!is.isArrowFunction(callback) && !is.isFunctionExpression(callback)) {
		return source(callback, { checker: ctx.checker, value });
	}

	const bodies = callbackBody(callback.body);
	const first = callback.parameters[0];
	const method = call.expression;

	if (!bodies?.length || !is.isPropertyAccessExpression(method)) {
		return unresolved("変換関数の返却経路が複雑です。", {
			node: callback,
			checker: ctx.checker,
		});
	}

	return alternatives(
		bodies.flatMap((body) => {
			if (
				first &&
				is.isIdentifier(body) &&
				ctx.checker.getSymbolAtLocation(body) ===
					ctx.checker.getSymbolAtLocation(first.name)
			) {
				return ctx.visit(method.expression, "array");
			}

			return ctx.visit(
				body,
				ctx.checker.isArrayType(ctx.checker.getTypeAtLocation(body))
					? "array"
					: "item",
			);
		}),
	);
};

const reduce = (call: CallExpression, ctx: Context) => {
	const [callback, initial] = call.arguments;

	if (
		!initial ||
		!callback ||
		!is.isArrowFunction(callback) ||
		!callback.parameters[0]
	) {
		return unresolved("reduce の累積値を追跡できません。", {
			node: call,
			checker: ctx.checker,
		});
	}

	const body = unwrap(callback.body);
	const first = is.isArrayLiteralExpression(body)
		? body.elements[0]
		: undefined;

	if (
		!first ||
		!is.isSpreadElement(first) ||
		!is.isIdentifier(first.expression) ||
		!is.isArrayLiteralExpression(body) ||
		ctx.checker.getSymbolAtLocation(first.expression) !==
			ctx.checker.getSymbolAtLocation(callback.parameters[0].name)
	) {
		return unknown("reduce の累積値が単純な追記ではありません。");
	}

	return sequence([
		ctx.visit(initial, "array"),
		...body.elements.slice(1).map((item) => ctx.visit(item, "item")),
	]);
};

export const methodCall = (call: CallExpression, ctx: Context) => {
	const method = call.expression;

	if (!is.isPropertyAccessExpression(method)) {
		return;
	}

	const receiver = method.expression;

	if (!ctx.checker.isArrayType(ctx.checker.getTypeAtLocation(receiver))) {
		const property = ctx.checker.getSymbolAtLocation(method.name);
		const library = property?.declarations.some((item) =>
			/lib\..*\.d\.ts$/.test(String(item.path)),
		);

		if (library && method.name.text === "get") {
			return [empty()];
		}

		return;
	}

	switch (method.name.text) {
		case "map":
		case "flatMap":
			return transform(call, ctx);

		case "filter":
		case "sort":
		case "toSorted":
			return ctx.visit(receiver, "array");

		case "concat":
			return sequence(
				[receiver, ...call.arguments].map((item) =>
					ctx.visit(
						item,
						ctx.checker.isArrayType(ctx.checker.getTypeAtLocation(item))
							? "array"
							: "item",
					),
				),
			);

		case "reduce":
			return reduce(call, ctx);

		default:
			return unknown("未対応の配列操作です。");
	}
};
