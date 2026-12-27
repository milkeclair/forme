package paths

import (
	"encoding/json"
	"go/ast"
	"go/token"
	"go/types"
	"strconv"
	"strings"

	"github.com/milkeclair/forme/languages/go/facts"
)

type sample struct {
	text     string
	fields   map[string]sample
	rows     []sample
	call     *facts.TestCall
	function *types.Func
}

func (value sample) encoded() string {
	if value.call != nil || value.text == "" {
		return unknown
	}

	return value.text
}

func (value sample) length() string {
	if value.text == null {
		return "n:0"
	}

	if text, isText := strings.CutPrefix(value.text, "s:"); isText {
		return "n:" + strconv.Itoa(len(text))
	}

	if value.rows != nil {
		return "n:" + strconv.Itoa(len(value.rows))
	}

	return unknown
}

type environment map[types.Object]sample

type testScan struct {
	*routine
	funcs  declarations
	locals environment
	*trace
	conditional bool
}

func (scan testScan) value(expr ast.Expr) sample {
	if literal := scan.literal(expr); literal != unknown {
		return sample{text: literal}
	}

	if function, ok := scan.file.TypesInfo.Uses[facts.IdentifierOf(expr)].(*types.Func); ok && function.Pkg() != nil {
		return sample{function: function.Origin()}
	}

	switch item := ast.Unparen(expr).(type) {
	case *ast.Ident:
		return scan.locals[scan.file.TypesInfo.ObjectOf(item)]

	case *ast.SelectorExpr:
		return scan.value(item.X).fields[item.Sel.Name]

	case *ast.CompositeLit:
		return scan.composite(item)

	case *ast.CallExpr:
		return scan.invoke(item)

	case *ast.UnaryExpr:
		if item.Op == token.AND {
			scan.bind(item.X, sample{})

			return sample{text: "nonNull"}
		}

		if item.Op == token.NOT {
			return scan.negate(item)
		}
	}

	return sample{}
}

func (scan testScan) composite(expr *ast.CompositeLit) sample {
	typ := scan.file.TypesInfo.TypeOf(expr)
	if typ == nil {
		return sample{}
	}

	switch base := typ.Underlying().(type) {
	case *types.Slice, *types.Array:
		rows := []sample{}

		for _, item := range expr.Elts {
			if _, isKeyed := item.(*ast.KeyValueExpr); isKeyed {
				return sample{}
			}

			rows = append(rows, scan.value(item))
		}

		return sample{rows: rows}

	case *types.Struct:
		return scan.record(expr, base)
	}

	return sample{}
}

func (scan testScan) record(expr *ast.CompositeLit, shape *types.Struct) sample {
	fields := map[string]sample{}

	for index, item := range expr.Elts {
		if pair, ok := item.(*ast.KeyValueExpr); ok {
			if id, ok := pair.Key.(*ast.Ident); ok {
				fields[id.Name] = scan.value(pair.Value)
			}
		} else if index < shape.NumFields() {
			fields[shape.Field(index).Name()] = scan.value(item)
		}
	}

	return sample{fields: fields}
}

func (scan testScan) assign(stmt *ast.AssignStmt) {
	for index, expr := range stmt.Rhs {
		value := scan.value(expr)
		if len(stmt.Rhs) == len(stmt.Lhs) {
			scan.bind(stmt.Lhs[index], value)
		} else if len(stmt.Rhs) == 1 {
			scan.tuple(stmt, value)
		}
	}
}

func (scan testScan) tuple(stmt *ast.AssignStmt, value sample) {
	for index, name := range stmt.Lhs {
		if index == 0 {
			scan.bind(name, value)
		} else if id, ok := name.(*ast.Ident); ok {
			symbol := scan.file.TypesInfo.ObjectOf(id)
			if symbol != nil && types.Identical(symbol.Type(), types.Universe.Lookup(failure).Type()) {
				scan.bind(name, sample{call: value.call, text: errResult})
			}
		}
	}
}

func (scan testScan) negate(item *ast.UnaryExpr) sample {
	value := scan.value(item.X)
	switch value.text {
	case positive:
		value.text = negative

	case negative:
		value.text = positive

	default:
		value.text = "!"
	}

	return value
}

func (value sample) input() string {
	if value.fields == nil || value.text != "" {
		return value.encoded()
	}

	fields := make(map[string]string, len(value.fields))
	for name, field := range value.fields {
		fields[name] = field.encoded()
	}

	encoded, err := json.Marshal(fields)
	if err != nil {
		return unknown
	}

	return "object:" + string(encoded)
}
