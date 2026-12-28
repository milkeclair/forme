package paths

import (
	"go/ast"
	"go/types"
	"strings"
)

const (
	equalMethod = "Equal"
	testify     = "github.com/stretchr/testify/"
	cmp         = "github.com/google/go-cmp/cmp"
	gomega      = "github.com/onsi/gomega"
)

func (scan testScan) external(symbol *types.Func, invocation invocation) sample {
	path, name := symbol.Pkg().Path(), symbol.Name()
	args := invocation.args

	switch path {
	case "fmt", "log":
		if strings.HasPrefix(name, "Print") {
			return sample{}
		}

	case testPackage:
		if name == "Log" || name == "Logf" {
			return sample{}
		}

	case testify + "assert", testify + "require":
		return scan.assertions(symbol, invocation)

	case cmp:
		if (name == "Diff" || name == equalMethod) && len(args) == pairSize {
			return comparison(name, args)
		}

	case gomega, gomega + "/types":
		return scan.match(name, invocation)
	}

	scan.unknownUse(args)

	return sample{}
}

func (scan testScan) testify(name string, args []sample) {
	if len(args) == 0 {
		return
	}

	switch name {
	case equalMethod, "EqualValues", "Exactly", "NotEqual":
		if len(args) < pairSize {
			return
		}

		kind := equal
		if name == "NotEqual" {
			kind = unequal
		}

		scan.verify(args[1], check{kind, args[0].encoded()})

	case "True", "False":
		scan.verify(args[0], check{equal, strings.ToLower(name)})

	case "NoError", errorMethod:
		kind := noError
		if name == errorMethod {
			kind = failure
		}

		scan.verify(args[0], check{kind, unknown})

	default:
		scan.unknownUse(args)
	}
}

func (scan testScan) match(name string, invocation invocation) sample {
	args := invocation.args

	switch name {
	case "NewWithT", "NewGomegaWithT":
		if len(args) > 0 && args[0].text == testPackage {
			return sample{text: gomega}
		}

	case equalMethod, "BeTrue", "BeFalse":
		if name == "BeTrue" {
			return sample{text: positive}
		}

		if name == "BeFalse" {
			return sample{text: negative}
		}

		if len(args) > 0 {
			return args[0]
		}

	case "To", "ToNot", "NotTo", "Should", "ShouldNot":
		return scan.gomegaCall(name, invocation)
	}

	return sample{}
}

func (scan testScan) gomegaCall(name string, invocation invocation) sample {
	args := invocation.args

	selector, ok := invocation.call.Fun.(*ast.SelectorExpr)
	if !ok || len(args) == 0 {
		return sample{}
	}

	expect, ok := selector.X.(*ast.CallExpr)
	if !ok || len(expect.Args) == 0 {
		return sample{}
	}

	symbol := scan.resolve(expect)
	if symbol == nil || !expectSource(symbol.Pkg().Path()) || (symbol.Name() != "Expect" && symbol.Name() != "Ω") {
		return sample{}
	}

	if symbol.Signature().Recv() != nil && !scan.bound(expect, gomega) {
		scan.unknownUse([]sample{scan.value(expect.Args[0])})

		return sample{}
	}

	kind := equal
	if name != "To" && name != "Should" {
		kind = unequal
	}

	scan.verify(scan.value(expect.Args[0]), check{kind, args[0].encoded()})

	return sample{}
}

func (scan testScan) assertions(symbol *types.Func, invoke invocation) sample {
	args := invoke.args
	if symbol.Signature().Recv() == nil {
		if len(args) == 0 || args[0].text != testPackage {
			scan.unknownUse(args)

			return sample{}
		}

		if symbol.Name() == "New" {
			return sample{text: testify}
		}

		args = args[1:]
	} else if !scan.bound(invoke.call, testify) {
		scan.unknownUse(args)

		return sample{}
	}

	name := strings.TrimSuffix(symbol.Name(), "f")
	if name == "Panics" || name == "NotPanics" {
		scan.panics(name, invoke)
	} else {
		scan.testify(name, args)
	}

	return sample{}
}

func expectSource(path string) bool {
	return path == gomega || path == gomega+"/types" || path == gomega+"/internal"
}
