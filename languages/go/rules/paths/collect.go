package paths

import (
	"go/ast"
	"go/types"
	"strings"

	"github.com/milkeclair/forme/languages/go/facts"
)

const (
	testPackage = "testing"
	discard     = "discard"
	errResult   = "err"
	errorMethod = "Error"
	pairSize    = 2
	unknown     = "?"
	uncertain   = "unknown"
	null        = "null"
	failure     = "error"
	thrown      = "throw"
	boolean     = "bool"
	positive    = "true"
	negative    = "false"
)

type routine struct {
	file    facts.Source
	decl    *ast.FuncDecl
	symbol  *types.Func
	lengths map[int]bool
}

type declarations map[string]*routine

func functions(file facts.Source) []*routine {
	var result []*routine

	for _, item := range file.File.Decls {
		decl, ok := item.(*ast.FuncDecl)
		if !ok || decl.Body == nil {
			continue
		}

		symbol, ok := file.TypesInfo.Defs[decl.Name].(*types.Func)
		if ok {
			result = append(result, &routine{file, decl, symbol, map[int]bool{}})
		}
	}

	return result
}

func Collect(files []facts.Source, scope facts.Scope) {
	funcs := declarations{}
	var tests []*routine

	for _, file := range files {
		if scope[file.Path].Generated {
			continue
		}

		for _, fn := range functions(file) {
			funcs[fn.symbol.FullName()] = fn
			if !file.IsTest() {
				fn.branches(fn.decl.Body.List, []facts.Guard{})
			} else if facts.IsTestCase(fn.decl) && strings.HasPrefix(fn.decl.Name.Name, "Test") {
				tests = append(tests, fn)
			}
		}
	}

	for _, fn := range tests {
		scan := testScan{routine: fn, funcs: funcs, locals: environment{}, trace: &trace{map[string]bool{}, map[*facts.TestCall]link{}}}
		scan.testBody(fn.decl.Type, fn.decl.Body)
	}

	if len(files) > 0 {
		unresolved(files[0].Report, funcs)
	}
}
