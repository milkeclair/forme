package aggregation

import (
	"go/ast"
	"go/types"

	"github.com/milkeclair/forme/languages/go/facts"
)

// return が内側のブロックにあっても、外側で作った要素を見落とさない。
func (scan block) hasLiteral(expr ast.Expr) bool {
	slice, ok := scan.file.TypesInfo.TypeOf(expr).Underlying().(*types.Slice)
	if !ok {
		return true
	}

	for _, decl := range scan.file.File.Decls {
		if decl.Pos() <= expr.Pos() && expr.End() <= decl.End() {
			return scan.containsElement(decl, slice.Elem())
		}
	}

	return true
}

func (scan block) containsElement(decl ast.Decl, element types.Type) bool {
	for node := range ast.Preorder(decl) {
		literal, ok := node.(*ast.CompositeLit)
		if !ok {
			continue
		}

		typ := scan.file.TypesInfo.TypeOf(literal)
		if typ == nil || types.AssignableTo(typ, element) {
			return true
		}
	}

	return false
}

func (scan block) checkConstruction(expr ast.Expr, paths []facts.GenerationPath) {
	hasChecked := false

	for index, path := range paths {
		if path.Reason == "" || path.Constructed != 0 {
			continue
		}

		if !hasChecked && scan.hasLiteral(expr) {
			return
		}

		hasChecked = true
		paths[index].Known = &facts.Completeness{Construction: true}
	}
}
