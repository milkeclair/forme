package config

import (
	"path"
	"strings"
)

type Settings struct {
	Generated     []string `json:"generated"`
	PublicEntries []string `json:"publicEntries"`
	ModuleExports []string `json:"moduleExports"`
	Groups        []string `json:"groups"`
}

func (settings Settings) IsPublic(file string) bool {
	return matches(file, settings.PublicEntries)
}

func (settings Settings) IsModuleExport(file string) bool {
	return matches(file, settings.ModuleExports)
}

func matches(file string, entries []string) bool {
	for _, entry := range entries {
		pattern := path.Clean(entry)

		base, isRecursive := strings.CutSuffix(pattern, "/...")
		if isRecursive && (strings.HasPrefix(file, base+"/") || base == ".") {
			return true
		}

		if pattern == "..." {
			return true
		}

		for _, candidate := range []string{file, path.Dir(file)} {
			if isMatch, _ := path.Match(pattern, candidate); isMatch {
				return true
			}
		}
	}

	return false
}

func (settings Settings) IsGenerated(file string) bool {
	for _, output := range settings.Generated {
		if output == file || (strings.HasSuffix(output, "/") && strings.HasPrefix(file, output)) {
			return true
		}
	}

	return false
}
