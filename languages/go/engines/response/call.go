package response

import (
	"strings"

	"golang.org/x/tools/go/ssa"
)

func CheckCall(call *ssa.Call, start int) bool {
	filename := call.Parent().Prog.Fset.PositionFor(call.Pos(), false).Filename
	isTest := strings.HasSuffix(filename, "_test.go")

	refs := call.Referrers()
	if refs == nil {
		return false
	}

	for _, ref := range *refs {
		value, ok := ref.(*ssa.Extract)
		if ok && value.Index == 0 && value.Type().String() == "*net/http.Response" {
			check := flow{response: value, test: isTest, seen: map[*ssa.BasicBlock]bool{}}

			return check.closed(call.Block(), start)
		}
	}

	return false
}
