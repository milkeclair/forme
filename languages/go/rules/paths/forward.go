package paths

import (
	"go/ast"
	"go/token"

	"github.com/milkeclair/forme/languages/go/facts"
)

type trace struct {
	stack map[string]bool
	links map[*facts.TestCall]link
}

type link struct {
	target *facts.TestCall
	yes    string
	no     string
}

func (scan testScan) forward(parent *facts.TestCall) {
	body := scan.decl.Body.List
	if len(body) == 0 {
		return
	}

	switch first := body[0].(type) {
	case *ast.ReturnStmt:
		if len(first.Results) == 1 {
			scan.direct(first.Results[0], parent)
		}

	case *ast.IfStmt:
		scan.relay(first, parent)
	}
}

func (scan testScan) direct(expr ast.Expr, parent *facts.TestCall) {
	if call, ok := ast.Unparen(expr).(*ast.CallExpr); ok {
		child := scan.invoke(call)
		if child.call != nil {
			scan.links[parent] = link{target: child.call}
		}
	}
}

const (
	equal   = "equal"
	unequal = "notEqual"
	noError = "noError"
)

type check struct {
	kind     string
	expected string
}

func (scan testScan) verify(result sample, assertion check) {
	call := result.call
	if call == nil {
		return
	}

	if scan.conditional {
		assertion = check{uncertain, unknown}
	}

	if assertion.kind == uncertain && call.Check != discard {
		return
	}

	if (result.text == "diff" && assertion.expected == "s:") || (result.text == "comparison" && assertion.expected == positive) {
		assertion.expected = result.fields["expected"].encoded()
	}

	if result.text == "!" {
		assertion.expected = negated(assertion.expected)
	}

	if result.text == errResult && assertion.expected == null {
		assertion = assertion.errorCheck()
	}

	call.Check = assertion.kind
	call.Expected = assertion.expected

	if nested, ok := scan.links[call]; ok {
		scan.verify(sample{call: nested.target}, nested.translate(assertion))
	}
}

func negated(value string) string {
	switch value {
	case positive:
		return negative

	case negative:
		return positive

	default:
		return unknown
	}
}

func (edge link) translate(assertion check) check {
	if edge.yes == "" {
		return assertion
	}

	if edge.yes == edge.no {
		return check{discard, unknown}
	}

	if assertion.kind == equal || assertion.kind == unequal {
		if assertion.expected == edge.yes {
			return check{assertion.kind, positive}
		}

		if assertion.expected == edge.no {
			return check{assertion.kind, negative}
		}
	}

	return check{uncertain, unknown}
}

func (scan testScan) relay(first *ast.IfStmt, parent *facts.TestCall) {
	if first.Init != nil || first.Else != nil {
		return
	}

	yes := scan.exitValue(first.Body.List)

	no := scan.exitValue(scan.decl.Body.List[1:])
	if yes == unknown || no == unknown {
		return
	}

	expr := ast.Unparen(first.Cond)
	if negate, ok := expr.(*ast.UnaryExpr); ok && negate.Op == token.NOT {
		expr = ast.Unparen(negate.X)
		yes, no = no, yes
	}

	if _, ok := expr.(*ast.CallExpr); ok {
		child := scan.value(expr)
		if child.call != nil {
			scan.links[parent] = link{child.call, yes, no}
		}
	}
}

func (assertion check) errorCheck() check {
	switch assertion.kind {
	case equal:
		return check{noError, unknown}

	case unequal:
		return check{failure, unknown}

	default:
		return assertion
	}
}
