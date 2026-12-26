package facts

import (
	"go/ast"
	"go/token"
	"go/types"
	"path/filepath"
	"strings"

	"golang.org/x/tools/go/packages"
)

type Source struct {
	*Report
	*packages.Package
	File *ast.File
	Path string
	Text string
}

func ProjectPath(filename string) string {
	root, err := filepath.Abs(".")
	if err != nil {
		return ""
	}

	relative, err := filepath.Rel(root, filename)
	if err != nil || strings.HasPrefix(relative, ".."+string(filepath.Separator)) {
		return ""
	}

	return filepath.ToSlash(relative)
}

func (source Source) Location(pos token.Pos) string {
	position := source.Fset.PositionFor(pos, false)
	position.Filename = ProjectPath(position.Filename)

	return position.String()
}

func (source Source) LineCount() int {
	return strings.Count(strings.TrimSuffix(source.Text, "\n"), "\n") + 1
}

func (source Source) IsTest() bool { return strings.HasSuffix(source.Path, "_test.go") }

func (source Source) LocalStruct(typ types.Type) *types.Struct {
	base := types.Unalias(typ)
	if ptr, ok := base.(*types.Pointer); ok {
		base = types.Unalias(ptr.Elem())
	}

	if named, ok := base.(*types.Named); ok {
		symbol := named.Obj()

		filename := source.Fset.PositionFor(symbol.Pos(), false).Filename
		if !symbol.Pos().IsValid() || ProjectPath(filename) == "" {
			return nil
		}
	}

	shape, _ := base.Underlying().(*types.Struct)

	return shape
}

func IdentifierOf(expr ast.Expr) *ast.Ident {
	switch item := ast.Unparen(expr).(type) {
	case *ast.Ident:
		return item

	case *ast.SelectorExpr:
		return item.Sel
	}

	return nil
}

func (file Source) HasConstraints() bool {
	if file.IsTest() || strings.Contains(file.Text, "//go:build") ||
		strings.Contains(file.Text, "// +build") {
		return true
	}

	return strings.Contains(filepath.Base(file.Path), "_")
}
