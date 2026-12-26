import rules.organization.graph

namespace Organization

inductive Judgment where
  | satisfied
  | unsatisfied
  | unknown
  deriving DecidableEq

open Judgment

private def decideCondition (isKnown isSatisfied : Bool) : Judgment :=
  if !isKnown then unknown else if isSatisfied then satisfied else unsatisfied

private def conjunction (conditions : List Judgment) : Judgment :=
  if conditions.contains unsatisfied then unsatisfied
  else if conditions.contains unknown then unknown
  else satisfied

private def assess (path : GenerationPath) : Judgment :=
  let isComplete := path.reason.isNone
  let known := path.known.getD ⟨isComplete, isComplete, isComplete⟩
  conjunction [
    decideCondition known.construction (path.constructed > 0),
    decideCondition known.sources (path.sources.eraseDups.length >= 2),
    decideCondition known.types (path.types.eraseDups.length == 1)
  ]

-- 分岐をまたいで生成元を足すと、同時に実行されない処理を混在と誤認する。
private def witness (item : Aggregation) : Option GenerationPath :=
  if item.excluded.isSome then none else item.paths.find? (assess · == satisfied)

private def outcome (item : Aggregation) : Lean.Json := Id.run do
  let file := item.location

  if let some reason := item.excluded then
    return json% {"location":$file,"status":"excluded","reason":$reason}

  if (witness item).isSome then return json% {"location":$file,"status":"violation"}

  if let some path := item.paths.find? (assess · == unknown) then
    let reason := path.reason.getD "条件の判定に必要な情報が不足しています。"

    return json% {"location":$file,"status":"unknown","reason":$reason}

  if item.paths.isEmpty then
    return json% {"location":$file,"status":"unknown","reason":"返却経路がありません。"}

  return json% {"location":$file,"status":"valid"}

def outcomes (inventory : Option Inventory) :=
  (inventory.map fun input => input.aggregates.map outcome).getD #[]

def mixedAggregation : Policy .aggregate :=
  ⟨"集約処理に個別の要素の生成が混在しています。",
    fun ctx => ctx.input.aggregates.filterMap fun item => do
      let path ← witness item
      let count := path.sources.eraseDups.length

      let isKnown := path.known.all fun info => info.construction && info.sources && info.types
      let observation : Structure.Construction := ⟨isKnown, path.constructed, count, path.types.eraseDups.length⟩

      return ⟨observation, fun _ => ⟨item.location, s!"{count}つの関数の結果を集約しながら、{path.constructed}件の要素を直接計算しています。",
        json% {"producers":$(path.sources.eraseDups),"constructed":$(path.constructed)}⟩⟩⟩

theorem refuted_condition (conditions : List Judgment) (refuted : conditions.contains unsatisfied) :
    conjunction conditions = unsatisfied := by
  simp only [conjunction, refuted, ite_true]

theorem missing_evidence (conditions : List Judgment) (openCase : conditions.contains unknown)
    (possible : conditions.contains unsatisfied = false) : conjunction conditions = unknown := by
  simp only [conjunction, possible, openCase, Bool.false_eq_true, ite_false, ite_true]

theorem incomplete_condition (holds : Bool) : decideCondition false holds = unknown := by
  rfl

private theorem reported_path (item : Aggregation) (path : GenerationPath)
    (hit : witness item = some path) :
    item.excluded = none ∧ path ∈ item.paths ∧ assess path = satisfied := by
  unfold witness at hit
  split at hit
  · contradiction

  · next allowed =>
    have member : path ∈ item.paths := Array.mem_of_find?_eq_some hit
    have accepted : (assess path == satisfied) = true := Array.find?_some (p := fun value => assess value == satisfied) hit
    simp only [Bool.not_eq_true, Option.isSome_eq_false_iff, Option.isNone_iff_eq_none,
      beq_iff_eq] at allowed accepted

    exact ⟨allowed, member, accepted⟩

private theorem holds_iff (known holds : Bool) :
    decideCondition known holds = satisfied ↔ known = true ∧ holds = true := by
  cases known <;> cases holds <;> decide

private theorem all_three (construction sources types : Judgment) :
    conjunction [construction, sources, types] = satisfied ↔
      construction = satisfied ∧ sources = satisfied ∧ types = satisfied := by
  cases construction <;> cases sources <;> cases types <;> decide

private theorem mixed_path (path : GenerationPath) (hit : assess path = satisfied) :
    0 < path.constructed ∧ 2 ≤ path.sources.eraseDups.length ∧ path.types.eraseDups.length = 1 := by
  simp only [assess, all_three, holds_iff, decide_eq_true_eq, beq_iff_eq] at hit
  obtain ⟨⟨_, built⟩, ⟨_, many⟩, _, same⟩ := hit

  exact ⟨built, many, same⟩

end Organization
