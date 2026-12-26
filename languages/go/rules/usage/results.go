package usage

import (
	"go/ast"

	"github.com/milkeclair/forme/languages/go/facts"
)

func (names declarations) results(file facts.Source, body ast.Node) map[*ast.Ident]string {
	flows := results{}

	for node := range ast.Preorder(body) {
		switch statement := node.(type) {
		case *ast.ReturnStmt:
			for _, expr := range statement.Results {
				flows.record(expr, file.Location(expr.Pos()))
			}

		case *ast.AssignStmt:
			ident := singleBinding(statement)
			if ident == nil {
				continue
			}

			if symbol := file.TypesInfo.Defs[ident]; symbol != nil {
				key := file.Location(ident.Pos())
				names[symbol] = key
				flows.record(statement.Rhs[0], key)
			}
		}
	}

	return flows
}

func singleBinding(statement *ast.AssignStmt) *ast.Ident {
	if len(statement.Lhs) != 1 || len(statement.Rhs) != 1 {
		return nil
	}

	ident, _ := statement.Lhs[0].(*ast.Ident)

	return ident
}

type results map[*ast.Ident]string

func (flows results) record(expr ast.Expr, key string) {
	for node := range ast.Preorder(expr) {
		if ident, ok := node.(*ast.Ident); ok {
			flows[ident] = key
		}
	}
}
