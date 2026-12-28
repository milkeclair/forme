package declarations

import (
	"go/ast"
	"go/types"

	"github.com/milkeclair/forme/languages/go/facts"
	"golang.org/x/tools/go/packages"
	"golang.org/x/tools/go/types/typeutil"
)

func localCallee(pkg *packages.Package, item *ast.CallExpr) *types.Func {
	callable, ok := typeutil.Callee(pkg.TypesInfo, item).(*types.Func)
	if !ok || callable.Pkg() == nil {
		return nil
	}

	filename := pkg.Fset.PositionFor(callable.Pos(), false).Filename
	if facts.ProjectPath(filename) == "" {
		return nil
	}

	return callable
}

func contextOffset(sig *types.Signature) int {
	params := sig.Params()
	if params.Len() > 0 && types.Unalias(params.At(0).Type()).String() == "context.Context" {
		return 1
	}

	return 0
}

type binding struct {
	expected types.Type
	value    ast.Expr
}

func (fixed fixedSignatures) bindInterface(pkg *packages.Package, pair binding) {
	if pair.expected == nil {
		return
	}

	contract, ok := pair.expected.Underlying().(*types.Interface)
	if !ok || contract.NumMethods() == 0 {
		return
	}

	actual := pkg.TypesInfo.TypeOf(pair.value)
	if actual == nil || types.IsInterface(actual) || !types.Implements(actual, contract) {
		return
	}

	// 同名の別型や、実装型だけが持つメソッドには契約を広げない。
	for required := range contract.Methods() {
		declaration := pkg.Fset.PositionFor(required.Pos(), false)
		if !required.Pos().IsValid() || facts.ProjectPath(declaration.Filename) != "" {
			continue
		}

		method, _, _ := types.LookupFieldOrMethod(actual, false, required.Pkg(), required.Name())
		if method != nil {
			fixed[pkg.Fset.PositionFor(method.Pos(), false)] = true
		}
	}
}

func (fixed fixedSignatures) bindArguments(pkg *packages.Package, call *ast.CallExpr) {
	target := pkg.TypesInfo.Types[call.Fun]
	if target.Type == nil {
		return
	}

	if target.IsType() && len(call.Args) == 1 {
		fixed.bindInterface(pkg, binding{target.Type, call.Args[0]})

		return
	}

	sig, ok := target.Type.Underlying().(*types.Signature)
	if !ok {
		return
	}

	for index, arg := range call.Args {
		expected := argumentType(sig, index)
		fixed.bindInterface(pkg, binding{expected, arg})
	}
}

func argumentType(sig *types.Signature, index int) types.Type {
	params := sig.Params()
	if sig.Variadic() && index >= params.Len()-1 {
		if tail, ok := params.At(params.Len() - 1).Type().Underlying().(*types.Slice); ok {
			return tail.Elem()
		}
	}

	if index >= params.Len() {
		return nil
	}

	return params.At(index).Type()
}
