package response

import (
	"go/token"
	"slices"

	"golang.org/x/tools/go/ssa"
)

type flow struct {
	response ssa.Value
	test     bool
	seen     map[*ssa.BasicBlock]bool
}

// 同じ応答が全分岐で閉じられることを確認する。再帰・ループでは元の指摘を残す。
func (check flow) closed(block *ssa.BasicBlock, start int) bool {
	if check.seen[block] {
		return false
	}

	check.seen[block] = true
	defer delete(check.seen, block)

	for _, instruction := range block.Instrs[start:] {
		switch item := instruction.(type) {
		case ssa.CallInstruction:
			if effect := check.callEffect(item); effect != unchanged {
				return effect == released
			}

		case *ssa.Store:
			if check.bodyField(item.Addr) || item.Addr == check.response {
				return false
			}

		case *ssa.If:
			return check.branchClosed(item)
		}
	}

	return check.allClosed(block.Succs)
}

func (check flow) allClosed(successors []*ssa.BasicBlock) bool {
	if len(successors) == 0 {
		return false
	}

	for _, next := range successors {
		if !check.closed(next, 0) {
			return false
		}
	}

	return true
}

func (check flow) bodyField(value ssa.Value) bool {
	field, ok := value.(*ssa.FieldAddr)

	return ok && field.X == check.response && field.Type().String() == "*io.ReadCloser"
}

type bodyEffect int

const (
	unchanged bodyEffect = iota
	released
	uncertain
)

func (check flow) callEffect(instruction ssa.CallInstruction) bodyEffect {
	call := instruction.Common()

	_, isAsync := instruction.(*ssa.Go)
	if !isAsync && call.IsInvoke() {
		receiver, ok := call.Value.(*ssa.UnOp)
		if ok && receiver.Op == token.MUL && check.bodyField(receiver.X) && call.Method.Name() == "Close" {
			return released
		}
	}

	index := slices.Index(call.Args, check.response)
	if index < 0 {
		return unchanged
	}

	target := call.StaticCallee()
	if target == nil || len(target.Blocks) == 0 || index >= len(target.Params) {
		return uncertain
	}

	if isAsync {
		return uncertain
	}

	delegated := flow{response: target.Params[index], seen: check.seen}
	if delegated.closed(target.Blocks[0], 0) {
		return released
	}

	if readsOnly(target.Params[index]) {
		return unchanged
	}

	return uncertain
}

// 別の Body に差し替えた後の Close で元の応答の解放漏れを隠さない。
func readsOnly(param *ssa.Parameter) bool {
	for _, use := range *param.Referrers() {
		field, ok := use.(*ssa.FieldAddr)
		if !ok {
			return false
		}

		for _, access := range *field.Referrers() {
			read, ok := access.(*ssa.UnOp)
			if !ok || read.Op != token.MUL {
				return false
			}
		}
	}

	return true
}

func (check flow) branchClosed(branch *ssa.If) bool {
	condition, isComparison := branch.Cond.(*ssa.BinOp)
	if !isComparison || !isNil(condition.Y) || (condition.Op != token.NEQ && condition.Op != token.EQL) {
		return check.allClosed(branch.Block().Succs)
	}

	nonNil, whenNil := branch.Block().Succs[0], branch.Block().Succs[1]
	if condition.Op == token.EQL {
		nonNil, whenNil = whenNil, nonNil
	}

	if condition.X == check.response {
		return (check.test && failsTest(nonNil)) || check.closed(nonNil, 0)
	}

	result, ok := check.response.(*ssa.Extract)

	failure, isResult := condition.X.(*ssa.Extract)
	if ok && isResult && result.Tuple == failure.Tuple && failure.Type().String() == "error" {
		if errorExcludesBody(result, failure) {
			return check.closed(whenNil, 0)
		}
	}

	return check.allClosed(branch.Block().Succs)
}
