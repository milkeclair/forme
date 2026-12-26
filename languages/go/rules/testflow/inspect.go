package testflow

import (
	"go/ast"

	"github.com/milkeclair/forme/languages/go/facts"
)

func Collect(files []facts.Source, scope facts.Scope) {
	for _, file := range files {
		if file.IsTest() && !scope[file.Path].Generated {
			inspect(file)
		}
	}
}

func inspect(file facts.Source) {
	var previous ast.Node
	var tests []*ast.FuncDecl

	for _, decl := range file.File.Decls {
		function, _ := decl.(*ast.FuncDecl)
		if !facts.IsTestCase(function) {
			previous = nil
			continue
		}

		file.AddFact(file.Location(function.Pos()), &facts.TestLine{
			Span: file.Span(previous, function), Subtest: true, Bindings: []int{},
		})
		previous = function
		tests = append(tests, function)
	}

	for _, function := range tests {
		testBody{file, function.Body.List, function.Type.Params}.collect()
	}
}
