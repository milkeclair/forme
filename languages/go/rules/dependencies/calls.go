package dependencies

import (
	"go/ast"
	"go/types"

	"github.com/milkeclair/forme/languages/go/facts"
	"golang.org/x/tools/go/types/typeutil"
)

func receiverName(fn *types.Func) string {
	receiver := fn.Signature().Recv()
	if receiver == nil {
		return ""
	}

	base := types.Unalias(receiver.Type())
	if pointer, ok := base.(*types.Pointer); ok {
		base = types.Unalias(pointer.Elem())
	}

	if named, ok := base.(*types.Named); ok {
		return named.Obj().Name()
	}

	return ""
}

func calleeName(expr ast.Expr) *ast.Ident {
	switch item := ast.Unparen(expr).(type) {
	case *ast.IndexExpr:
		return facts.IdentifierOf(item.X)

	case *ast.IndexListExpr:
		return facts.IdentifierOf(item.X)
	}

	return facts.IdentifierOf(expr)
}

type callScope struct {
	file  facts.Source
	owner string
}

func (scope callScope) collect(body ast.Node) []facts.CallSite {
	var links []facts.CallSite
	direct := map[*ast.Ident]bool{}
	file := scope.file

	for node := range ast.Preorder(body) {
		if call, ok := node.(*ast.CallExpr); ok && typeutil.StaticCallee(file.TypesInfo, call) != nil {
			direct[calleeName(call.Fun)] = true
		}

		id, ok := node.(*ast.Ident)
		if !ok {
			continue
		}

		target, ok := file.TypesInfo.Uses[id].(*types.Func)
		if !ok || target.Pkg() != file.Types {
			continue
		}

		links = append(links, facts.CallSite{
			Owner:  scope.owner,
			Target: file.Location(target.Origin().Pos()),
			Use:    file.Location(id.Pos()),
			Direct: direct[id],
		})
	}

	return links
}

func collectCalls(file facts.Source, calls *facts.Calls) {
	for _, decl := range file.File.Decls {
		fn, ok := decl.(*ast.FuncDecl)
		if !ok {
			scope := callScope{file, file.Location(decl.Pos())}
			calls.Links = append(calls.Links, scope.collect(decl)...)
			continue
		}

		symbol, ok := file.TypesInfo.Defs[fn.Name].(*types.Func)
		if !ok || fn.Body == nil {
			continue
		}

		location := file.Location(fn.Name.Pos())
		calls.Nodes = append(calls.Nodes, facts.Routine{
			Location: location,
			Name:     fn.Name.Name,
			Receiver: receiverName(symbol),
			Visible:  fn.Name.IsExported(),
		})
		scope := callScope{file, location}
		calls.Links = append(calls.Links, scope.collect(fn.Body)...)
	}
}
