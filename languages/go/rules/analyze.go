package rules

import (
	"github.com/milkeclair/forme/languages/go/config"
	"github.com/milkeclair/forme/languages/go/facts"
	"github.com/milkeclair/forme/languages/go/rules/aggregation"
	"github.com/milkeclair/forme/languages/go/rules/declarations"
	"github.com/milkeclair/forme/languages/go/rules/dependencies"
	"github.com/milkeclair/forme/languages/go/rules/paths"
	"github.com/milkeclair/forme/languages/go/rules/testflow"
	"github.com/milkeclair/forme/languages/go/rules/usage"
)

func Analyze(project facts.Project, settings config.Settings) (facts.Surface, error) {
	scope := facts.Scope{}

	for _, file := range project.Files {
		scope[file.Path] = facts.FileScope{
			Entry:     settings.IsPublic(file.Path),
			Declared:  settings.IsModuleExport(file.Path),
			Generated: settings.IsGenerated(file.Path),
		}
	}

	surface, err := usage.Collect(project, scope)
	if err != nil {
		return facts.Surface{}, err
	}

	surface.Inventory = dependencies.Inventory(project.Files, scope)
	surface.Inventory.Scope.Tests = usage.TestUnits(project.Files, scope)
	surface.Inventory.Aggregates = aggregation.Collect(project.Files, scope)

	dependencies.CollectImports(project.Files, dependencies.Options{Groups: settings.Groups, Scope: scope})
	dependencies.CollectHelpers(project.Files)
	declarations.CheckDeprecatedUses(project.Files)
	declarations.InspectFiles(project.Files)
	testflow.Collect(project.Files, scope)
	paths.Collect(project.Files, scope)

	return surface, nil
}
