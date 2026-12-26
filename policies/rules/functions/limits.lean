import facts.subject

namespace Limits

def nestingLimit := 2

private def tooDeep (parents : Nat) := decide (parents > nestingLimit)

def nesting : Rule :=
  ⟨"functions/nesting", "外側の関数は2段以内にしてください。",
    selectFacts fun
      | .observed (.depth parents) => tooDeep parents
      | _ => false⟩

private def excessive (output : Returns) :=
  decide (output.count - output.trailingError.toNat > 2)

def returnCount : Rule :=
  ⟨"functions/returnCount", "末尾の error を除き、戻り値は2つまでにしてください。",
    selectFacts fun
      | .observed (.result output) => excessive output
      | _ => false⟩

theorem nesting_iff (parents : Nat) : tooDeep parents = true ↔ 4 ≤ parents + 1 := by
  simp only [tooDeep, nestingLimit, gt_iff_lt, decide_eq_true_eq]
  omega

theorem returns_iff (output : Returns) :
    excessive output = true ↔ output.count ≥ 3 + output.trailingError.toNat := by
  simp only [excessive, gt_iff_lt, decide_eq_true_eq]
  omega

end Limits
