package testflow

import (
	"go/ast"

	"github.com/milkeclair/forme/languages/go/facts"
)

func (body testBody) consumer(index int, stmt ast.Stmt) *facts.ResultUse {
	if check, ok := stmt.(*ast.IfStmt); ok {
		if check.Init != nil || check.Else != nil || len(check.Body.List) != 1 || callOf(check.Body.List[0]) == nil {
			return nil
		}

		origins := body.origins(check.Cond, index)
		if len(origins) == 0 && !body.contextCall(check.Body.List[0]) {
			return nil
		}

		return &facts.ResultUse{Origins: origins, Helpers: []int{}, Form: facts.CallForm{Conditional: true, ErrorGuard: body.guard(check.Cond)}}
	}

	call := callOf(stmt)
	if call == nil || nested(body.file.TypesInfo, stmt) != nil {
		return nil
	}

	origins := body.origins(call, index)

	return &facts.ResultUse{Origins: origins, Helpers: []int{}, Form: facts.CallForm{HasInput: len(origins) > 0}}
}

func (body testBody) contextCall(stmt ast.Stmt) bool {
	inputs := body.inputs(stmt)
	for _, field := range body.params.List {
		for _, name := range field.Names {
			if inputs[body.file.TypesInfo.Defs[name]] {
				return true
			}
		}
	}

	return false
}

func (body testBody) inspectChildren(stmt ast.Stmt, sub *ast.FuncLit) {
	switch loop := stmt.(type) {
	case *ast.RangeStmt:
		testBody{body.file, loop.Body.List, body.params}.collect()

	case *ast.ForStmt:
		testBody{body.file, loop.Body.List, body.params}.collect()

	default:
		if sub != nil {
			testBody{body.file, sub.Body.List, sub.Type.Params}.collect()
		}
	}
}

func (body testBody) collect() {
	var previous ast.Node

	for index, stmt := range body.statements {
		sub := nested(body.file.TypesInfo, stmt)
		body.file.AddFact(body.file.Location(stmt.Pos()), &facts.TestLine{
			Span: body.file.Span(previous, stmt),
			Use:  body.consumer(index, stmt), Subtest: sub != nil, Bindings: []int{},
		})
		previous = stmt
	}

	for _, stmt := range body.statements {
		body.inspectChildren(stmt, nested(body.file.TypesInfo, stmt))
	}
}
