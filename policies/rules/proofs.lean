import facts.subject

namespace ProofStyle

private def tooDeep (depth : Nat) := decide (depth > 1)

def proofStyle : List Rule := [
  ⟨"proofs/explicitConclusion", "exact 内の関数適用は1段までにしてください。",
    selectFacts fun
      | .observed (.conclusion depth) => tooDeep depth
      | _ => false⟩,
  ⟨"proofs/explicitIntermediateType", "have で示す中間命題を明示してください。",
    selectFacts fun
      | .observed (.hypothesis typed) => !typed
      | _ => false⟩,
  ⟨"proofs/explicitSimp", "only で簡約に使う補題を明示してください。",
    selectFacts fun
      | .observed (.simplify onlyFlag) => !onlyFlag
      | _ => false⟩
]

theorem conclusion_iff (depth : Nat) : tooDeep depth = true ↔ 2 ≤ depth := by
  simp only [tooDeep, gt_iff_lt, decide_eq_true_eq]

  exact Nat.succ_le_iff.symm

end ProofStyle
