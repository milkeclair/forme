import type { Checker } from "typescript/sync";

// --write は修正後にプログラムを作り直す。古い型やシンボルを次の検査へ持ち越さない。
export const perChecker = <T extends object>(
	create: (checker: Checker) => T,
) => {
	const instances = new WeakMap<Checker, T>();

	return (checker: Checker) => {
		const cached = instances.get(checker);

		if (cached) {
			return cached;
		}

		const instance = create(checker);
		instances.set(checker, instance);

		return instance;
	};
};
