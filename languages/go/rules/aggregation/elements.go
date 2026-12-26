package aggregation

import (
	"go/ast"
	"go/types"

	"github.com/milkeclair/forme/languages/go/facts"
)

func (scan block) producer(name *ast.Ident) string {
	object := scan.file.TypesInfo.Uses[name]
	if alias := scan.aliases[object]; alias != "" {
		return alias
	}

	if fn, ok := object.(*types.Func); ok {
		return scan.functions[scan.file.Fset.PositionFor(fn.Pos(), false)]
	}

	return ""
}

func (scan block) computed(record *ast.CompositeLit) bool {
	isComputed := false
	ast.Inspect(record, func(node ast.Node) bool {
		switch item := node.(type) {
		case *ast.FuncLit:
			return false

		case *ast.CallExpr:
			isComputed = isComputed || scan.producer(facts.IdentifierOf(item.Fun)) != ""
		}

		return !isComputed
	})

	return isComputed
}

func (scan block) trace(expr ast.Expr) facts.GenerationPath {
	result := facts.GenerationPath{Sources: []string{}, Types: []string{}, Reason: "生成元を追跡できません。"}

	switch item := ast.Unparen(expr).(type) {
	case *ast.Ident:
		if saved, ok := scan.locals[scan.file.TypesInfo.Uses[item]]; ok {
			return saved
		}

	case *ast.CompositeLit:
		typ := scan.file.TypesInfo.TypeOf(item)
		if _, ok := typ.Underlying().(*types.Slice); ok {
			return scan.combine(item.Elts)
		}

		result.Reason = ""

		result.Types = []string{types.Unalias(typ).String()}
		if scan.computed(item) {
			result.Constructed = 1
		}

	case *ast.CallExpr:
		return scan.call(item, result)
	}

	return result
}

func (scan block) call(item *ast.CallExpr, result facts.GenerationPath) facts.GenerationPath {
	name := facts.IdentifierOf(item.Fun)

	builtin, ok := scan.file.TypesInfo.Uses[name].(*types.Builtin)
	if ok && builtin.Name() == "make" && len(item.Args) > 1 && scan.file.TypesInfo.Types[item.Args[1]].Value != nil && scan.file.TypesInfo.Types[item.Args[1]].Value.String() == "0" {
		return scan.combine(nil)
	}

	if ok && builtin.Name() == "append" {
		return scan.combine(item.Args)
	}

	if source := scan.producer(facts.IdentifierOf(item.Fun)); source != "" {
		typ := scan.file.TypesInfo.TypeOf(item)
		if slice, isSlice := typ.Underlying().(*types.Slice); isSlice {
			typ = slice.Elem()
		}

		result.Sources = []string{source}
		result.Types = []string{types.Unalias(typ).String()}
		result.Reason = ""
	}

	return result
}

func (scan block) combine(items []ast.Expr) facts.GenerationPath {
	result := facts.GenerationPath{Sources: []string{}, Types: []string{}}

	for _, item := range items {
		part := scan.trace(item)
		result.Sources = append(result.Sources, part.Sources...)
		result.Types = append(result.Types, part.Types...)
		result.Constructed += part.Constructed

		if part.Reason != "" {
			result.Reason = part.Reason
		}
	}

	return result
}
