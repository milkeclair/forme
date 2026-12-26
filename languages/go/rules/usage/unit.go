package usage

import (
	"go/ast"
	"go/types"

	"github.com/milkeclair/forme/languages/go/facts"
)

type declarations map[types.Object]string

func (names declarations) collect(file facts.Source, isRoot bool) facts.SourceUnit {
	unit := facts.SourceUnit{Path: file.Path, Root: isRoot, Exports: []facts.Binding{}, Links: []facts.Link{}}

	register := func(name *ast.Ident) {
		if file.File.Name.Name == facts.MainName && name.Name == facts.MainName {
			unit.Root = true
		}

		unit.Body = true
		location := file.Location(name.Pos())
		names[file.TypesInfo.Defs[name]] = location

		if name.IsExported() {
			unit.Exports = append(unit.Exports, facts.Binding{Name: name.Name, Location: location})
		}
	}

	for _, item := range file.File.Decls {
		switch decl := item.(type) {
		case *ast.FuncDecl:
			unit.Body = true

			names[file.TypesInfo.Defs[decl.Name]] = file.Location(decl.Name.Pos())

			if decl.Recv == nil {
				register(decl.Name)
			}

		case *ast.GenDecl:
			for _, name := range declaredNames(decl) {
				register(name)
			}
		}
	}

	return unit
}

func values(decl *ast.GenDecl) []*ast.ValueSpec {
	var result []*ast.ValueSpec

	for _, item := range decl.Specs {
		if spec, ok := item.(*ast.ValueSpec); ok {
			result = append(result, spec)
		}
	}

	return result
}

type reference struct {
	name *ast.Ident
	body ast.Node
}

func owners(file *ast.File) []reference {
	var result []reference

	for _, item := range file.Decls {
		switch decl := item.(type) {
		case *ast.FuncDecl:
			if decl.Body != nil {
				result = append(result, reference{decl.Name, decl.Body})
			}

		case *ast.GenDecl:
			for _, value := range values(decl) {
				for index, name := range value.Names {
					result = append(result, reference{name, initializer(value, index)})
				}
			}
		}
	}

	return result
}

func (names declarations) links(file facts.Source) []facts.Link {
	links := []facts.Link{}

	for _, decl := range owners(file.File) {
		owner := file.Location(decl.name.Pos())

		flows := names.results(file, decl.body)
		for item := range ast.Preorder(decl.body) {
			ident, ok := item.(*ast.Ident)
			if !ok {
				continue
			}

			target, isFound := names[file.TypesInfo.Uses[ident]]
			if isFound {
				links = append(links, facts.Link{Owner: owner, Target: target, Use: file.Location(ident.Pos()), Flow: flows[ident]})
			}
		}
	}

	return links
}

func initializer(value *ast.ValueSpec, index int) ast.Node {
	if len(value.Values) == len(value.Names) {
		return value.Values[index]
	}

	return value
}

func declaredNames(decl *ast.GenDecl) []*ast.Ident {
	var result []*ast.Ident

	for _, value := range values(decl) {
		result = append(result, value.Names...)
	}

	return result
}
