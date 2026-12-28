package paths

import (
	"go/ast"
	"go/constant"
	"go/token"
	"go/types"

	"github.com/milkeclair/forme/languages/go/facts"
	"golang.org/x/tools/go/types/typeutil"
)

func opaque() facts.Guard {
	return facts.Guard{Value: unknown, Op: unknown, Truth: true, Domain: uncertain}
}

func invert(guard facts.Guard) facts.Guard {
	guard.Truth = !guard.Truth

	return guard
}

func (fn *routine) literal(expr ast.Expr) string {
	operand := fn.file.TypesInfo.Types[expr]
	if operand.IsNil() {
		return null
	}

	if operand.Value == nil {
		return unknown
	}

	switch operand.Value.Kind() {
	case constant.Bool:
		return operand.Value.ExactString()

	case constant.Int:
		return "n:" + operand.Value.ExactString()

	case constant.String:
		return "s:" + constant.StringVal(operand.Value)

	case constant.Unknown, constant.Complex, constant.Float:
		return unknown
	}

	return unknown
}

func domainOf(typ types.Type) string {
	base, ok := typ.Underlying().(*types.Basic)
	if !ok {
		return "nullish"
	}

	switch {
	case base.Kind() == types.Uintptr:
		return "uint"

	case base.Info()&types.IsInteger != 0:
		return types.Typ[base.Kind()].Name()

	case base.Info()&types.IsBoolean != 0:
		return boolean

	case base.Info()&types.IsString != 0:
		return "string"
	}

	return uncertain
}

func (fn *routine) parameter(expr ast.Expr) facts.Guard {
	arg := ast.Unparen(expr)

	call, isLength := arg.(*ast.CallExpr)
	if isLength {
		builtin, isBuiltin := builtinOf(fn.file.TypesInfo, call)
		if !isBuiltin || builtin.Name() != "len" || len(call.Args) != 1 {
			return opaque()
		}

		arg = ast.Unparen(call.Args[0])
	}

	if selector, ok := arg.(*ast.SelectorExpr); ok && !isLength {
		return fn.field(selector)
	}

	id, ok := arg.(*ast.Ident)
	if !ok {
		return opaque()
	}

	guard := fn.slot(id)
	if isLength && guard.Op != unknown {
		fn.lengths[guard.Slot] = true
		guard.Domain = "uint"
	}

	return guard
}

func (fn *routine) slot(id *ast.Ident) facts.Guard {
	params := fn.symbol.Signature().Params()
	for index := range params.Len() {
		param := params.At(index)
		if fn.file.TypesInfo.Uses[id] != param {
			continue
		}

		return facts.Guard{Slot: index, Domain: domainOf(param.Type()), Truth: true}
	}

	return opaque()
}

func builtinOf(info *types.Info, call *ast.CallExpr) (*types.Builtin, bool) {
	builtin, ok := info.Uses[facts.IdentifierOf(call.Fun)].(*types.Builtin)

	return builtin, ok
}

func (fn *routine) comparison(expr *ast.BinaryExpr) facts.Guard {
	op := expr.Op.String()

	slot, value := expr.X, expr.Y
	if fn.literal(slot) != unknown {
		slot, value = value, slot
		op = map[string]string{"<": ">", ">": "<", "<=": ">=", ">=": "<=", "==": "==", "!=": "!="}[op]
	}

	guard := fn.parameter(slot)

	guard.Value = fn.literal(value)
	if guard.Op == unknown || guard.Value == unknown {
		return opaque()
	}

	guard.Op = op

	return guard
}

func (fn *routine) condition(expr ast.Expr) facts.Guard {
	switch item := ast.Unparen(expr).(type) {
	case *ast.UnaryExpr:
		if item.Op == token.NOT {
			return invert(fn.condition(item.X))
		}

	case *ast.BinaryExpr:
		if item.Op.Precedence() == token.EQL.Precedence() {
			return fn.comparison(item)
		}

	case *ast.Ident, *ast.SelectorExpr:
		guard := fn.parameter(item)
		if guard.Domain == boolean {
			guard.Op = "=="
			guard.Value = positive

			return guard
		}
	}

	return opaque()
}

func (fn *routine) resolve(call *ast.CallExpr) *types.Func {
	symbol, ok := typeutil.Callee(fn.file.TypesInfo, call).(*types.Func)
	if !ok || symbol.Pkg() == nil {
		return nil
	}

	return symbol.Origin()
}

// 埋め込みとポインタ経由の参照は、単一のフィールド名では経路を復元できない。
func (fn *routine) field(expr *ast.SelectorExpr) facts.Guard {
	field := fn.file.TypesInfo.Selections[expr]
	if field == nil || field.Kind() != types.FieldVal || field.Indirect() || len(field.Index()) != 1 {
		return opaque()
	}

	id, ok := ast.Unparen(expr.X).(*ast.Ident)
	if !ok {
		return opaque()
	}

	guard := fn.slot(id)
	if guard.Op != unknown {
		guard.Property = field.Obj().Name()
		guard.Domain = domainOf(field.Type())
	}

	return guard
}
