import rules.organization.graph

namespace Organization

private structure Use where
  file : String
  common : String
  slot : String
  shape : String
  deriving BEq, Hashable

private abbrev Pairs := Std.HashMap Separation (Array (String × Names))

private def eligible (graph : Graph) (item : Slot) : Bool :=
  let target := item.target
  let dir := directoryOf target
  !item.shape.isEmpty && !item.slot.isEmpty &&
    !graph.scope.roots.contains target && !(dir.isPrefixOf (directoryOf item.file)) &&
    (members graph.runtime item.file).contains target &&
    (members graph.outgoing target).isEmpty &&
    !(members graph.incoming target).toList.any (directoryOf · == dir)

private def collect (ctx : Context) : Std.HashMap Use Names := Id.run do
  let mut groups : Std.HashMap Use Names := {}

  for item in ctx.input.slots do
    if !eligible ctx.graph item then continue

    let key : Use := ⟨item.file, folder (folder item.target), item.slot, item.shape⟩
    groups := groups.insert key ((groups.getD key {}).insert item.target)

  return groups

private def pairs (ctx : Context) : Pairs := Id.run do
  let mut split : Pairs := {}

  for (key, files) in collect ctx do
    let mut dirs : Index := {}

    for file in files do
      dirs := add dirs (folder file, file)

    for left in dirs.keys do
      for right in dirs.keys do
        if left >= right then continue

        let pair : Separation := ⟨left, right⟩
        let targets := (members dirs left).union (members dirs right)
        split := split.insert pair ((split.getD pair #[]).push (key.file, targets))

  return split

-- 同じ部品の組を何度参照しても、独立した分散の証拠にはならない。
private def repeated (tests : Names) (uses : Array (String × Names)) : Bool :=
  uses.any fun (first, left) =>
    uses.any fun (second, right) =>
      first != second && tests.contains first == tests.contains second && !left.toList.any right.contains

private def inspect (ctx : Context) : Array (Structure.Candidate .scattered Problem) := Id.run do
  let splits := pairs ctx
  let mut issues := #[]
  let active := splits.keys.filter (fun key => repeated ctx.graph.scope.tests (splits.getD key #[]))

  let sorted := active.mergeSort fun first second =>
    first.left < second.left || (first.left == second.left && first.right < second.right)

  for pair in sorted do
    let uses := (splits.getD pair #[]).map fun (caller, targets) =>
      (caller, ordered targets)
    let evidence := uses.toList.mergeSort fun left right =>
      left.1 < right.1 || (left.1 == right.1 && String.intercalate "\n" left.2 < String.intercalate "\n" right.2)

    issues := issues.push ⟨(true, ctx.separations.contains pair), fun _ =>
      Problem.mk (folder pair.left)
      s!"{pair.left} と {pair.right} に異なる部品の組が繰り返し分散しています。配置を見直すか modules.separations に分離の理由を指定してください。"
      (json% {"directories":[$(pair.left),$(pair.right)],"uses":$evidence})⟩

  for pair in ctx.separations do
    issues := issues.push ⟨(active.contains pair, true), fun _ =>
      Problem.mk "forme.json"
      s!"{pair.left} と {pair.right} の分散がないため modules.separations の指定は不要です。"
      (json% {"unused":$pair})⟩

  return issues

def scatteredUse : Policy .scattered :=
  ⟨"複数の利用元で部品の分散が繰り返されています。", inspect⟩

private theorem distinct_uses (tests : Names) (uses : Array (String × Names))
    (hit : repeated tests uses = true) :
    ∃ first ∈ uses, ∃ second ∈ uses, first.1 ≠ second.1 ∧
      tests.contains first.1 = tests.contains second.1 ∧
      ∀ name ∈ first.2.toList, second.2.contains name = false := by
  simp only [repeated, Array.any_eq_true', Bool.and_eq_true, bne_iff_ne, beq_iff_eq,
    Bool.not_eq_true', List.any_eq_false, Bool.not_eq_true] at hit
  obtain ⟨first, left, second, right, ⟨different, same⟩, disjoint⟩ := hit

  exact ⟨first, left, second, right, different, same, disjoint⟩

end Organization
