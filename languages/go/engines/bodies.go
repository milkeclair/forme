package engines

import (
	"fmt"

	"github.com/milkeclair/forme/languages/go/engines/response"
	"golang.org/x/tools/go/packages"
	"golang.org/x/tools/go/ssa"
	"golang.org/x/tools/go/ssa/ssautil"
)

// bodyclose が指摘した呼び出しだけを再検査する。テスト用に再コンパイルした
// 同一ファイルも含め、全ての解析結果が一致した位置だけを返す。
func VerifiedBodies(positions []string) ([]string, error) {
	options := &packages.Config{Mode: packages.LoadSyntax, Tests: true, BuildFlags: []string{"-mod=readonly"}}

	loaded, err := packages.Load(options, "./...")
	if err != nil {
		return nil, err
	}

	if packages.PrintErrors(loaded) > 0 {
		return nil, fmt.Errorf("HTTP応答の解析に失敗しました")
	}

	prog, _ := ssautil.Packages(loaded, ssa.InstantiateGenerics)
	prog.Build()

	checks := review{requested: map[string]bool{}, verified: map[string]bool{}}
	for _, position := range positions {
		checks.requested[position] = true
	}

	for fn := range ssautil.AllFunctions(prog) {
		for _, block := range fn.Blocks {
			checks.visit(block)
		}
	}

	result := []string{}

	for _, position := range positions {
		if checks.verified[position] {
			result = append(result, position)
		}
	}

	return result, nil
}

type review struct {
	requested map[string]bool
	verified  map[string]bool
}

func (checks review) visit(block *ssa.BasicBlock) {
	for index, instruction := range block.Instrs {
		call, isCall := instruction.(*ssa.Call)
		if !isCall {
			continue
		}

		pos := call.Parent().Prog.Fset.PositionFor(call.Pos(), false)

		key := pos.String()
		if !checks.requested[key] {
			continue
		}

		if wasVerified, hasRecord := checks.verified[key]; hasRecord && !wasVerified {
			continue
		}

		checks.verified[key] = response.CheckCall(call, index+1)
	}
}
