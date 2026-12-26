import type { AnyJsExportClause, JsModule } from "@biomejs/runtime/plugin";
import { ast, defineRule, registerDiagnostic } from "@biomejs/runtime/plugin";
import { lookup } from "../decisions/lookup.ts";

const valueCount = (clause: AnyJsExportClause | undefined) => {
	if (
		!clause ||
		("typeToken" in clause && clause.typeToken) ||
		clause.kind === "TS_TYPE_ALIAS_DECLARATION" ||
		clause.kind === "TS_INTERFACE_DECLARATION" ||
		clause.kind === "TS_DECLARE_FUNCTION_DECLARATION"
	) {
		return 0;
	}

	if ("specifiers" in clause) {
		return clause.specifiers.filter((entry) => !entry.typeToken).length;
	}

	if (clause.kind === "JS_EXPORT_FROM_CLAUSE") {
		registerDiagnostic(
			clause,
			"error",
			"[exports/singleExport] 公開する値を1つ明示してください。",
		);

		return 0;
	}

	if (clause.kind !== "JS_VARIABLE_DECLARATION_CLAUSE") {
		return 1;
	}

	const entries = clause.declaration?.declarators;

	if (entries?.some((entry) => entry.id?.kind !== "JS_IDENTIFIER_BINDING")) {
		registerDiagnostic(
			clause,
			"error",
			"[exports/singleExport] 公開する値を1つ明示してください。",
		);

		return 0;
	}

	return entries?.length ?? 1;
};

const checkModule = (node: JsModule) => {
	const exports = node.items.filter((item) => item.kind === "JS_EXPORT");
	const count = exports.reduce(
		(sum, item) => sum + valueCount(item.exportClause),
		0,
	);

	if (!lookup.exports.allowedCounts[count]) {
		registerDiagnostic(
			exports[exports.length - 1],
			"error",
			"[exports/singleExport] 値の export は1ファイル1つまでです。",
		);
	}
};

export const singleExport = defineRule({
	query: ast("JS_MODULE"),
	run: checkModule,
});
