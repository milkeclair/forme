import { requireBlank } from "./requireBlank.ts";

export const aroundControl = requireBlank({
	rule: "aroundControl",
	message: "[spacing/aroundControl] 分岐・ループの前後に空行を入れてください。",
});
