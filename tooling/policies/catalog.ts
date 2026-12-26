import metadata from "../../dist/catalog.json";

export const catalog = {
	typescript: metadata.typescript.map(({ rule }) => rule),
	common: metadata.common.map(({ rule }) => rule),
	lean: metadata.lean.map(({ rule }) => rule),
	go: metadata.go.map(({ rule }) => rule),
};
