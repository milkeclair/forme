package usage

import (
	"fmt"

	"github.com/milkeclair/forme/languages/go/facts"
	"golang.org/x/tools/go/ssa"
	"golang.org/x/tools/go/ssa/ssautil"
)

func (roots entryPoints) surface(files []facts.Source, scope facts.Scope) facts.Surface {
	production, inactive := roots.sources(files, scope)
	names := declarations{}
	surface := facts.Surface{Inactive: inactive, Files: []facts.SourceUnit{}, Functions: []*facts.PublicFunction{}, Selectors: [][]string{}}
	functions := publicFunctions{}
	tables := dispatchTables{}

	// ファイルの並びに左右されないよう、利用箇所を調べる前に宣言を揃える。
	for _, file := range production {
		isEntry := scope[file.Path].Entry || scope[file.Path].Declared
		surface.Functions = append(surface.Functions, functions.collect(file, isEntry)...)
		surface.Files = append(surface.Files, names.collect(file, scope[file.Path].Entry))
		tables.collect(file.File, file.TypesInfo)
	}

	for index, file := range production {
		surface.Files[index].Links = names.links(file)
		scanner := surfaceScanner{file, functions, tables}
		surface.Selectors = append(surface.Selectors, scanner.collectUses()...)
	}

	return surface
}

func Collect(project facts.Project, scope facts.Scope) (facts.Surface, error) {
	loaded, files := project.Loaded, project.Files
	prog, pkgs := ssautil.AllPackages(loaded, ssa.InstantiateGenerics)
	prog.Build()

	roots := mainEntries(pkgs)

	for _, file := range files {
		if !file.IsTest() && scope[file.Path].Entry {
			roots.addPublicAPI(prog.Package(file.Types), publicFile{file.File, file.TypesInfo})
		}
	}

	if len(roots.production) == 0 {
		return facts.Surface{}, fmt.Errorf("main がない場合は go.publicEntries に公開パッケージを指定してください")
	}

	roots.includeDependencies(loaded)
	roots.collectUsage(files, testDependencies(files))

	return roots.surface(files, scope), nil
}
