package facts

import (
	"go/ast"
	"strings"
)

type Span struct {
	Previous   int  `json:"previous"`
	Line       int  `json:"line"`
	Whitespace bool `json:"whitespace"`
}

type CallForm struct {
	Chained     bool `json:"chained"`
	InlineCall  bool `json:"inlineCall"`
	HasInput    bool `json:"hasInput"`
	Conditional bool `json:"conditional"`
	ErrorGuard  bool `json:"errorGuard"`
}

type ResultUse struct {
	Origins []int    `json:"origins"`
	Helpers []int    `json:"helpers"`
	Form    CallForm `json:"form"`
}

type TestLine struct {
	Origin
	Span     Span       `json:"span"`
	Subtest  bool       `json:"subtest"`
	Use      *ResultUse `json:"use"`
	Bindings []int      `json:"bindings"`
}

func (TestLine) kind() string { return "testLine" }

func (file Source) Span(before, after ast.Node) Span {
	current := file.Fset.PositionFor(after.Pos(), false)
	if before == nil {
		return Span{Line: current.Line}
	}

	previous := file.Fset.PositionFor(before.End(), false)
	gap := file.Text[previous.Offset:current.Offset]

	return Span{Previous: previous.Line, Line: current.Line, Whitespace: strings.TrimSpace(gap) == ""}
}

type Operand struct {
	Slot     int    `json:"slot"`
	Property string `json:"property,omitempty"`
	Domain   string `json:"domain"`
}

type Guard struct {
	Operand
	Op    string `json:"op"`
	Value string `json:"value"`
	Truth bool   `json:"truth"`
}

type TestBranch struct {
	Origin
	Owner     string  `json:"owner"`
	Condition Guard   `json:"condition"`
	Guards    []Guard `json:"guards"`
	Effect    string  `json:"effect"`
	Requires  []Guard `json:"requires,omitempty"`
}

func (TestBranch) kind() string { return "testBranch" }

type Assertion struct {
	Check    string `json:"check"`
	Expected string `json:"expected"`
}

type TestCall struct {
	Origin
	Target string   `json:"target"`
	Inputs []string `json:"inputs"`
	Assertion
	Guards []Guard `json:"guards"`
}

func (TestCall) kind() string { return "testCall" }
