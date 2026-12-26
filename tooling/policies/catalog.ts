import metadata from "../../dist/catalog.json";

export const catalog = {
	common: metadata.common.map(({ rule }) => rule),
	lean: metadata.lean.map(({ rule }) => rule),
	go: metadata.go.map(({ rule }) => rule),
};
