import facts.tests

namespace TestFlow

structure Marker where
  phase : Phase
  known : Bool
  reason : String
  deriving Inhabited

private def overlaps (left right : Array Nat) := left.any right.contains

-- 後続の独立した呼び出しや再利用があるときは、途中の処理を検証と断定しない。
private def terminal (item : Use) (rest : Array Statement) : Bool := Id.run do
  if item.form.conditional then return true

  if item.form.chained then
    if item.form.inlineCall then return true

    if rest.any (fun stmt => overlaps item.sources stmt.bindings) then return false

    return !item.sources.isEmpty || (rest[0]?.bind (·.use)).any (·.form.chained) ||
      rest.all (·.use.isSome)

  if item.form.inlineCall || item.sources.isEmpty then return false

  return rest.all fun stmt => stmt.use.any fun next =>
    !next.form.hasInput || (!next.form.inlineCall && overlaps item.sources next.sources)

private def action (sources : Array Nat) : Marker :=
  if sources.size == 1 then ⟨.act, true, "結果の生成元を1文に特定しました。"⟩
  else ⟨.act, false, "複数の生成元があり実行位置を特定できません。"⟩

private def consumption (isKnown : Bool) : Marker :=
  let reason := if isKnown then "処理結果を条件または呼び出しで利用しています。"
    else "準備と結果の利用を区別できません。"
  ⟨.consume, isKnown, reason⟩

def classify (rows : Array Statement) : Std.HashMap Nat Marker := Id.run do
  let mut markers := {}
  let mut isChained := false

  for index in [:rows.size] do
    let wasChained := isChained
    isChained := false
    let some item := rows[index]!.use | continue
    isChained := item.form.chained
    let isKnown := (wasChained && isChained) || terminal item (rows.extract (index + 1) rows.size)

    if isKnown && !item.form.inlineCall then
      if let some first := item.sources[0]? then
        if first < index && !(markers[first]?).any Marker.known then
          markers := markers.insert first (action item.sources)

    if !item.form.errorGuard && (isKnown || !item.sources.isEmpty) then
      markers := markers.insert index (consumption isKnown)

  return markers

theorem action_unique (sources : Array Nat) :
    (action sources).known = true ↔ sources.size = 1 := by
  by_cases one : sources.size = 1 <;> simp only [action, beq_iff_eq, one, ↓reduceIte, Bool.false_eq_true]

theorem reused_unconfirmed (item : Use) (rest : Array Statement)
    (plain : item.form.conditional = false) (chain : item.form.chained = true)
    (bound : item.form.inlineCall = false)
    (used : rest.any (fun stmt => overlaps item.sources stmt.bindings) = true) :
    terminal item rest = false := by
  simp only [terminal, plain, Bool.false_eq_true, ↓reduceIte, chain, bound, used, Id.run_pure]

end TestFlow
