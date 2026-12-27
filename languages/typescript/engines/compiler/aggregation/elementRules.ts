import type { Type } from "typescript/sync";
import { perChecker } from "../types/perChecker";

export const elementRules = perChecker((checker) => {
	const anyType = checker.getAnyType();
	const neverType = checker.getNeverType();
	const primitives = [
		checker.getStringType(),
		checker.getNumberType(),
		checker.getBooleanType(),
		checker.getBigIntType(),
	];

	const excluded = (type: Type): boolean => {
		if (type.isUnionType()) {
			return type.getTypes().every(excluded);
		}

		if (type === anyType || type === neverType) {
			return false;
		}

		return (
			type.isTupleType() ||
			checker.isArrayType(type) ||
			primitives.some((base) => checker.isTypeAssignableTo(type, base))
		);
	};

	return { anyType, excluded };
});
