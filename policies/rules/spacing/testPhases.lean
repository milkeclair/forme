import facts.subject
import rules.spacing.classify

open Lean
namespace TestFlow

private def gapAt (block : Array Statement × Std.HashMap Nat Marker) (index : Nat) : Option Gap := do
  let (rows, markers) := block
  let row ← rows[index]?
  let span := row.span
  let safe := span.whitespace && span.line > span.previous && span.previous > 0
  let unsafeReason := "同一行またはコメントを含むため位置を確定できません。"

  if index > 0 && row.subtest && rows[index - 1]?.any (·.subtest) then
    let reason := if safe then "同じ階層のテストケースが連続しています。" else unsafeReason

    return ⟨.cases, safe, span, reason⟩

  let marker ← markers[index]?
  guard (index > 0 || !marker.known)

  let prior := if index > 0 then markers[index - 1]? else none
  let before := ((prior.filter (·.known)).map (·.phase)).getD .arrange
  guard (marker.phase != before)
  let reason := if safe || index == 0 then marker.reason else unsafeReason

  return ⟨.phases before marker.phase, marker.known && safe, span, reason⟩

private def resolve (block : Array (Nat × Statement)) : Array Fact := Id.run do
  let rows := block.map Prod.snd
  let markers := classify rows
  let mut gaps := #[]

  for index in [:rows.size] do
    let some gap := gapAt (rows, markers) index | continue
    gaps := gaps.push (Fact.mk block[index]!.1 (.testGap gap))

  return gaps

-- 解析器はブロックごとに文を並べ、先頭の文では直前の行番号を0にする。
def prepare (facts : Array Fact) : Array Fact := Id.run do
  let mut block := #[]
  let mut result := #[]

  for fact in facts do
    if let .testLine row := fact.subject then
      if row.span.previous == 0 then
        result := result ++ resolve block
        block := #[]

      block := block.push (fact.id, row)
    else
      result := result.push fact

  return result ++ resolve block

def observations (facts : Array Fact) := facts.filterMap fun fact => do
  let .testGap gap := fact.subject | none
  let (before, after) := match gap.boundary with
    | .cases => (toJson "testCase", toJson "testCase")
    | .phases left right => (toJson left, toJson right)

  return json% {"id":$(fact.id),"before":$before,"after":$after,"confirmed":$(gap.confirmed),
    "reason":$(gap.reason),"insert":$(gap.insert)}

private inductive Kind where
  | cases | phases
  deriving DecidableEq

private def applies (kind : Kind) (gap : Gap) :=
  gap.insert.isSome && match gap.boundary with
    | .cases => kind == .cases
    | .phases before after => kind == .phases && before != after

def testPhases : Rule :=
  ⟨"spacing/testPhases", "テストの準備・実行・結果の利用を空行で区切ってください。",
    selectFacts fun
      | .testGap gap => applies .phases gap
      | _ => false⟩

def betweenTestCases : Rule :=
  ⟨"spacing/betweenTestCases", "テストケースの間に空行を入れてください。",
    selectFacts fun
      | .testGap gap => applies .cases gap
      | _ => false⟩

theorem edit_safe (gap : Gap) (line : Nat) (edit : gap.insert = some line) :
    gap.confirmed = true ∧ gap.span.whitespace = true ∧ gap.span.previous > 0 ∧
    gap.span.line = gap.span.previous + 1 ∧ line = gap.span.line := by
  simp only [Gap.insert, gt_iff_lt, Bool.and_eq_true, decide_eq_true_eq, beq_iff_eq,
    Option.ite_none_right_eq_some, Option.some.injEq] at edit
  obtain ⟨⟨⟨⟨known, space⟩, positive⟩, adjacent⟩, position⟩ := edit

  exact ⟨known, space, positive, adjacent, position.symm⟩

theorem uncertain_gap (gap : Gap) (uncertain : gap.confirmed = false) :
    applies .phases gap = false ∧ applies .cases gap = false := by
  simp only [applies, Gap.insert, uncertain, Bool.false_and, gt_iff_lt, Bool.false_eq_true, ↓reduceIte,
    Option.isSome_none, and_self]

theorem exclusive (gap : Gap) : (applies .cases gap && applies .phases gap) = false := by
  have distinct : (Kind.phases == Kind.cases) = false := by decide
  have other : (Kind.cases == Kind.phases) = false := by decide
  cases kind : gap.boundary <;>
    simp only [applies, kind, distinct, other, Bool.and_false, Bool.false_and]

end TestFlow
