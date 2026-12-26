package usage

import (
	"go/ast"
	"go/types"

	"github.com/milkeclair/forme/languages/go/facts"
)

type publicFunctions map[types.Object]*facts.PublicFunction

func (roots entryPoints) sources(files []facts.Source, scope facts.Scope) ([]facts.Source, []string) {
	var production []facts.Source
	inactive := []string{}

	for _, file := range files {
		if file.IsTest() || scope[file.Path].Generated {
			continue
		}

		if roots.packages[file.PkgPath] {
			production = append(production, file)
		} else if hasBody(file.File) {
			inactive = append(inactive, file.Path)
		}
	}

	return production, inactive
}

func hasBody(file *ast.File) bool {
	for _, decl := range file.Decls {
		switch item := decl.(type) {
		case *ast.FuncDecl:
			return true

		case *ast.GenDecl:
			if len(values(item)) > 0 {
				return true
			}
		}
	}

	return false
}

func (functions publicFunctions) collect(file facts.Source, isEntry bool) []*facts.PublicFunction {
	var declarations []*facts.PublicFunction

	for _, decl := range file.File.Decls {
		callable, ok := decl.(*ast.FuncDecl)
		if !ok || callable.Recv != nil || !callable.Name.IsExported() {
			continue
		}

		symbol := file.TypesInfo.Defs[callable.Name]
		info := &facts.PublicFunction{
			Name:     callable.Name.Name,
			Location: file.Location(callable.Name.Pos()),
			Entry:    isEntry,
			Users:    []string{},
		}
		functions[symbol] = info
		declarations = append(declarations, info)
	}

	return declarations
}
