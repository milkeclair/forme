package response

import (
	"go/types"
	"testing"

	"golang.org/x/tools/go/ssa"
)

func TestUnavailableFunction(t *testing.T) {
	seen := contracts{}

	if seen.safeErrors(nil, 1) {
		t.Fatal("呼び出し先が不明です")
	}
}

func TestNilResponse(t *testing.T) {
	seen := contracts{}
	response := ssa.NewConst(nil, types.NewPointer(types.Typ[types.Byte]))
	exit := &ssa.Return{Results: []ssa.Value{response, response}}
	target := &ssa.Function{Blocks: []*ssa.BasicBlock{{Instrs: []ssa.Instruction{exit}}}}

	if !seen.safeErrors(target, 1) {
		t.Fatal("応答を返さない関数です")
	}
}

func TestOpenSuccessors(t *testing.T) {
	check := flow{seen: map[*ssa.BasicBlock]bool{}}
	loop := &ssa.BasicBlock{}
	loop.Succs = []*ssa.BasicBlock{loop}

	if check.allClosed([]*ssa.BasicBlock{}) {
		t.Fatal("閉じずに終了しています")
	}

	if check.allClosed([]*ssa.BasicBlock{loop}) {
		t.Fatal("閉じずに循環しています")
	}
}
