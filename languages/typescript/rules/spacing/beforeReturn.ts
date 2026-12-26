import { requireBlank } from "./requireBlank.ts";

export const beforeReturn = requireBlank({
	rule: "beforeReturn",
	message: "[spacing/beforeReturn] return の前に空行を入れてください。",
});
