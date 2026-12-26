package testflow

import (
	"go/ast"
	"slices"

	"github.com/milkeclair/forme/languages/go/facts"
)

type use struct {
	origins     []int
	conditional bool
	guard       bool
}

func (body testBody) consumer(index int, stmt ast.Stmt) *use {
	if check, ok := stmt.(*ast.IfStmt); ok {
		if check.Init != nil || check.Else != nil || len(check.Body.List) != 1 || callOf(check.Body.List[0]) == nil {
			return nil
		}

		origins := body.origins(check.Cond, index)
		if len(origins) == 0 && !body.contextCall(check.Body.List[0]) {
			return nil
		}

		return &use{origins: origins, conditional: true, guard: body.guard(check.Cond)}
	}

	call := callOf(stmt)
	if call == nil || nested(body.file.TypesInfo, stmt) != nil {
		return nil
	}

	return &use{origins: body.origins(call, index)}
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

func terminal(item *use, rest []*use) bool {
	if item.conditional {
		return true
	}

	for _, next := range rest {
		if next == nil {
			return false
		}

		if len(next.origins) > 0 && !slices.ContainsFunc(next.origins, func(index int) bool { return slices.Contains(item.origins, index) }) {
			return false
		}
	}

	return true
}

func (body testBody) classify() map[int]facts.Boundary {
	markers := map[int]facts.Boundary{}

	uses := make([]*use, len(body.statements))
	for index, stmt := range body.statements {
		uses[index] = body.consumer(index, stmt)
	}

	for index, item := range uses {
		if item == nil || (!item.conditional && len(item.origins) == 0) {
			continue
		}

		confirmed := terminal(item, uses[index+1:])
		if confirmed && len(item.origins) > 0 {
			start := item.origins[0]
			if !markers[start].Confirmed {
				markers[start] = execution(item.origins)
			}
		}

		if !item.guard {
			markers[index] = consumption(confirmed)
		}
	}

	return markers
}

func consumption(confirmed bool) facts.Boundary {
	reason := "結果を条件または呼び出しで利用しています。"
	if !confirmed {
		reason = "準備と結果の利用を区別できません。"
	}

	return facts.Boundary{After: "consume", Confirmed: confirmed, Reason: reason}
}

func execution(origins []int) facts.Boundary {
	if len(origins) != 1 {
		return facts.Boundary{After: "act", Reason: "複数の生成元があり実行位置を特定できません。"}
	}

	return facts.Boundary{After: "act", Confirmed: true, Reason: "結果の生成元を1文に特定しました。"}
}

func (body testBody) inspectChildren(stmt ast.Stmt, sub *ast.FuncLit) {
	switch loop := stmt.(type) {
	case *ast.RangeStmt:
		testBody{body.file, loop.Body.List, body.params}.gaps()
	case *ast.ForStmt:
		testBody{body.file, loop.Body.List, body.params}.gaps()
	default:
		if sub != nil {
			testBody{body.file, sub.Body.List, sub.Type.Params}.gaps()
		}
	}
}

func (body testBody) gaps() {
	markers := body.classify()
	for index, stmt := range body.statements {
		sub := nested(body.file.TypesInfo, stmt)
		body.inspectChildren(stmt, sub)

		if index == 0 {
			continue
		}

		previous := body.statements[index-1]
		if sub != nil && nested(body.file.TypesInfo, previous) != nil {
			emit(body.file, edge{previous, stmt, caseGap()})
			continue
		}

		marker, ok := markers[index]
		if !ok {
			continue
		}

		marker.Before = "arrange"
		if prior := markers[index-1]; prior.Confirmed {
			marker.Before = prior.After
		}

		if marker.Before != marker.After {
			emit(body.file, edge{previous, stmt, marker})
		}
	}
}
