import facts.subject

namespace SpacingPolicy

def beforeReturn (pair : Adjacency) := pair.after == .returning

def aroundControl (pair : Adjacency) := pair.before == .control || pair.after == .control

private def betweenCases (pair : Adjacency) := pair.before == .branch && pair.after == .branch

private def spacing (label : String × String) (check : Adjacency → Bool) : Rule :=
  ⟨label.1, label.2, selectFacts fun
    | .observed (.neighbors pair) => check pair
    | _ => false⟩

def spacingRules := [
  spacing ("spacing/beforeReturn", "return・exact の前に空行を入れてください。") beforeReturn,
  spacing ("spacing/aroundControl", "分岐・ループの前後に空行を入れてください。") aroundControl,
  spacing ("spacing/betweenCases", "独立したケースの間に空行を入れてください。") betweenCases,
  Rule.mk "spacing/excessiveBlankLines" "連続した空行を1行にしてください。" (selectFacts fun
    | .observed .extraBlank => true
    | _ => false)
]

theorem control_iff (pair : Adjacency) :
    aroundControl pair = true ↔ pair.before = .control ∨ pair.after = .control := by
  simp only [aroundControl, Bool.or_eq_true, beq_iff_eq]

end SpacingPolicy
