package declarations

import (
	"go/ast"
	"go/token"
	"go/types"

	"github.com/milkeclair/forme/languages/go/facts"
	"golang.org/x/tools/go/packages"
	"golang.org/x/tools/go/types/typeutil"
)

// テスト用に再構築されたパッケージでも、同じ宣言を照合できるようにする。
type fixedSignatures map[token.Position]bool

func collectContracts(files []facts.Source) fixedSignatures {
	fixed := fixedSignatures{}

	for _, file := range files {
		for node := range ast.Preorder(file.File) {
			switch item := node.(type) {
			case *ast.KeyValueExpr:
				fixed.bindField(file.Package, assignment{item.Key, item.Value})

			case *ast.AssignStmt:
				if len(item.Lhs) == len(item.Rhs) {
					for index, key := range item.Lhs {
						fixed.bindField(file.Package, assignment{key, item.Rhs[index]})
					}
				}

			case *ast.CallExpr:
				fixed.bindBusMethods(file.Package, item)
			}
		}
	}

	return fixed
}

type assignment struct{ field, value ast.Expr }

func (fixed fixedSignatures) bindField(pkg *packages.Package, assign assignment) {
	field, ok := pkg.TypesInfo.Uses[facts.IdentifierOf(assign.field)].(*types.Var)
	if !ok || !field.IsField() || field.Pkg() == nil {
		return
	}

	if _, ok := field.Type().Underlying().(*types.Signature); !ok {
		return
	}

	declaration := pkg.Fset.PositionFor(field.Pos(), false)
	if facts.ProjectPath(declaration.Filename) != "" {
		return
	}

	if literal, ok := ast.Unparen(assign.value).(*ast.FuncLit); ok {
		fixed[pkg.Fset.PositionFor(literal.Pos(), false)] = true

		return
	}

	if fn, ok := pkg.TypesInfo.Uses[facts.IdentifierOf(assign.value)].(*types.Func); ok {
		fixed[pkg.Fset.PositionFor(fn.Pos(), false)] = true
	}
}

const busPath = "github.com/godbus/dbus/v5"

func (fixed fixedSignatures) bindBusMethods(pkg *packages.Package, call *ast.CallExpr) {
	method, ok := typeutil.Callee(pkg.TypesInfo, call).(*types.Func)
	if !ok || method.Pkg() == nil || method.Pkg().Path() != busPath {
		return
	}

	receiver := method.Signature().Recv()
	if receiver == nil || types.Unalias(receiver.Type()).String() != "*"+busPath+".Conn" {
		return
	}

	if method.Name() != "Export" && method.Name() != "ExportWithMap" {
		return
	}

	// マッピングは公開名の変更だけで、登録するメソッドを絞り込まない。
	index := objectIndex(pkg.TypesInfo, call.Fun)

	if index >= len(call.Args) {
		return
	}

	methods := types.NewMethodSet(pkg.TypesInfo.TypeOf(call.Args[index]))
	for method := range methods.Methods() {
		candidate := method.Obj()
		if isBusMethod(candidate) {
			fixed[pkg.Fset.PositionFor(candidate.Pos(), false)] = true
		}
	}
}

func isBusMethod(method types.Object) bool {
	signature, ok := method.Type().(*types.Signature)
	if !ok || !method.Exported() {
		return false
	}

	results := signature.Results()
	if results.Len() == 0 {
		return false
	}

	last := types.Unalias(results.At(results.Len() - 1).Type())

	return last.String() == "*"+busPath+".Error"
}

func objectIndex(info *types.Info, callee ast.Expr) int {
	selector, ok := ast.Unparen(callee).(*ast.SelectorExpr)
	if !ok {
		return 0
	}

	// (*Conn).ExportWithMap のメソッド式では第1引数がレシーバー。
	selection := info.Selections[selector]
	if selection != nil && selection.Kind() == types.MethodExpr {
		return 1
	}

	return 0
}
