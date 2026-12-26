package aggregation

import (
	"go/ast"
	"go/types"

	"github.com/milkeclair/forme/languages/go/facts"
)

func unresolved(reason string) facts.GenerationPath {
	return facts.GenerationPath{Types: []string{}, Sources: []string{}, Reason: reason}
}

func (scan block) declare(statement *ast.DeclStmt) {
	group, ok := statement.Decl.(*ast.GenDecl)
	if !ok {
		return
	}

	for _, item := range group.Specs {
		value, ok := item.(*ast.ValueSpec)
		if !ok || len(value.Names) != 1 {
			continue
		}

		symbol := scan.file.TypesInfo.Defs[value.Names[0]]
		if len(value.Values) == 1 {
			scan.locals[symbol] = scan.trace(value.Values[0])
		} else if _, isSlice := symbol.Type().Underlying().(*types.Slice); isSlice {
			scan.locals[symbol] = scan.combine(nil)
		}
	}
}

func (scan block) sorting(item *ast.ExprStmt) bool {
	call, ok := item.X.(*ast.CallExpr)
	if !ok {
		return false
	}

	name := facts.IdentifierOf(call.Fun)

	symbol := scan.file.TypesInfo.Uses[name]
	if symbol == nil || symbol.Pkg() == nil || symbol.Pkg().Path() != "slices" {
		return false
	}

	switch symbol.Name() {
	case "Sort", "SortFunc", "SortStableFunc":
		for _, arg := range call.Args[1:] {
			scan.invalidate(arg)
		}

		return true
	}

	return false
}

func (scan block) condition(expr ast.Expr) {
	for node := range ast.Preorder(expr) {
		if call, ok := node.(*ast.CallExpr); ok {
			scan.invalidate(call)
		}
	}
}

func (scan block) assign(item *ast.AssignStmt) {
	if len(item.Lhs) != 1 || len(item.Rhs) != 1 {
		scan.invalidate(item)

		return
	}

	identifier, ok := item.Lhs[0].(*ast.Ident)
	if !ok {
		scan.invalidate(item)

		return
	}

	source := item.Rhs[0]

	object := scan.file.TypesInfo.ObjectOf(identifier)
	if scan.record(source) {
		result := scan.trace(source)
		scan.invalidate(source)
		scan.locals[object] = result
	} else if name := facts.IdentifierOf(source); name != nil {
		scan.aliases[object] = scan.producer(name)
	} else {
		delete(scan.aliases, object)
		scan.invalidate(item)
	}
}
