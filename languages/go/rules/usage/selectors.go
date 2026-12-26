package usage

import (
	"go/ast"
	"go/types"
	"slices"

	"github.com/milkeclair/forme/languages/go/facts"
)

func (scan surfaceScanner) isParameter(value ast.Expr) bool {
	if value == nil {
		return false
	}

	name, isNamed := ast.Unparen(value).(*ast.Ident)
	if !isNamed {
		return false
	}

	variable, ok := scan.file.TypesInfo.Uses[name].(*types.Var)

	return ok && variable.Kind() == types.ParamVar
}

func (scan surfaceScanner) choices(values []ast.Expr) []string {
	var locations []string

	for _, value := range values {
		symbol := scan.file.TypesInfo.Uses[facts.IdentifierOf(value)]
		target := scan.functions[symbol]
		// 一部しか解決できない集合を、公開関数の一覧と誤認しない。
		if target == nil {
			return nil
		}

		if !slices.Contains(locations, target.Location) {
			locations = append(locations, target.Location)
		}
	}

	return locations
}

type surfaceScanner struct {
	file      facts.Source
	functions publicFunctions
	tables    dispatchTables
}

func (scan surfaceScanner) collectUses() [][]string {
	var groups [][]string

	for node := range ast.Preorder(scan.file.File) {
		var options []string

		switch item := node.(type) {
		case *ast.Ident:
			symbol := scan.file.TypesInfo.Uses[item]
			if target := scan.functions[symbol]; target != nil {
				target.Users = append(target.Users, scan.file.Location(item.Pos()))
			}

		case *ast.CallExpr:
			options = scan.mapChoices(item)

		case *ast.SwitchStmt:
			options = scan.switchChoices(item)
		}

		if len(options) > 1 {
			groups = append(groups, options)
		}
	}

	return groups
}

func (scan surfaceScanner) mapChoices(call *ast.CallExpr) []string {
	index, ok := ast.Unparen(call.Fun).(*ast.IndexExpr)
	if !ok || !scan.isParameter(index.Index) {
		return nil
	}

	symbol := scan.file.TypesInfo.Uses[facts.IdentifierOf(index.X)]

	literal := scan.tables[symbol]
	if literal == nil {
		return nil
	}

	var values []ast.Expr

	for _, item := range literal.Elts {
		pair, ok := item.(*ast.KeyValueExpr)
		if !ok {
			return nil
		}

		values = append(values, pair.Value)
	}

	return scan.choices(values)
}

func (scan surfaceScanner) switchChoices(stmt *ast.SwitchStmt) []string {
	if !scan.isParameter(stmt.Tag) {
		return nil
	}

	var values []ast.Expr

	for _, item := range stmt.Body.List {
		branch, isCase := item.(*ast.CaseClause)
		if !isCase || branch.List == nil {
			continue
		}

		if len(branch.Body) != 1 {
			return nil
		}

		result, ok := branch.Body[0].(*ast.ReturnStmt)
		if !ok || len(result.Results) != 1 {
			return nil
		}

		choice := ast.Unparen(result.Results[0])
		if call, ok := choice.(*ast.CallExpr); ok {
			choice = call.Fun
		}

		values = append(values, choice)
	}

	return scan.choices(values)
}
