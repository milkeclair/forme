import facts.subject

namespace ProofStyle

private def tooDeep (depth : Nat) := decide (depth > 1)

def trusted := ["propext", "Classical.choice", "Quot.sound"]

def noAxiom : Rule :=
  ⟨"proofs/noAxiom", "証明を伴わない公理宣言です。", selectFacts fun
    | .observed (.postulate _) => true
    | _ => false⟩

def trustedAxioms : Rule :=
  ⟨"proofs/trustedAxioms", "許可されていない公理に依存しています。", selectFacts fun
    | .observed (.proofUses _ dependencies) => dependencies.any (!trusted.contains ·)
    | _ => false⟩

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
