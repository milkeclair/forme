import rules.organization.graph

namespace Organization

private def words (file : String) : List String := Id.run do
  let name := (parts file).getLast?.getD ""
  let stem := String.intercalate "." (name.splitOn ".").dropLast
  let chars := stem.toList.toArray
  let mut result := []
  let mut word := ""

  for index in [:chars.size] do
    let current := chars[index]!
    let separator := [' ', '.', '_', '-'].contains current
    let prev := word.toList.getLast?.getD ' '
    let next := chars[index+1]?.getD ' '
    let boundary := current.isUpper && (prev.isLower || prev.isDigit || (prev.isUpper && next.isLower))

    if (separator || boundary) && !word.isEmpty then
      result := word.toLower :: result
      word := ""

    if !separator then word := word.push current

  if !word.isEmpty then result := word.toLower :: result

  return result.reverse

private def buckets (files : Names) : Index := Id.run do
  let mut index : Index := {}

  for file in files do
    let tokens := words file

    for length in [1:tokens.length] do
      index := add index (String.intercalate " " (tokens.take length), file)

  return index

-- 同じ親の全規約を列挙するレジストリだけでは、特定の接頭辞のまとまりを裏付けられない。
private def connections (graph : Graph) (group : Names) : Option (List (String × String)) := do
  let first ← group.toList.head?
  let dir := folder first
  let mut adjacent : Index := {}
  let mut links := []

  for target in group do
    for caller in members graph.incoming target do
      let uses := members graph.runtime caller

      if !uses.contains target then continue

      if !group.contains caller &&
          (members graph.outgoing caller).toList.any (fun dependency => folder dependency == dir && !group.contains dependency) then
        continue

      links := (caller, target) :: links
      adjacent := add (add adjacent (caller, target)) (target, caller)

  let mut visited : Names := {}
  let mut pending := [first]

  while !pending.isEmpty do
    let file :: rest := pending | break
    pending := rest

    if visited.contains file then continue

    visited := visited.insert file
    pending := (members adjacent file).toList ++ pending

  guard (group.toList.all visited.contains)

  return links.mergeSort fun left right => left.1 < right.1 || (left.1 == right.1 && left.2 <= right.2)

private def candidate (files group : Names) :=
  decide (3 ≤ group.size) && group.size != files.size

private def inspect (graph : Graph) (files : Names) : Array Problem := Id.run do
  let groups := buckets files
  let mut reported : Names := {}
  let mut issues := #[]
  let sorted := groups.keys.mergeSort fun left right =>
    (left.splitOn " ").length > (right.splitOn " ").length ||
    ((left.splitOn " ").length == (right.splitOn " ").length && left < right)

  for key in sorted do
    let group := members groups key

    if !candidate files group then continue

    if group.toList.any (fun file => reported.contains file || graph.scope.roots.contains file) then continue

    let some links := connections graph group | continue

    reported := reported.union group
    let names := ordered group
    let dir := folder names.head!

    issues := issues.push (Problem.mk dir
      s!"「{key}」で始まる{group.size}ファイルが依存・併用でつながっています。{String.intercalate "、" names}"
      (json% {"prefix":$key,"files":$names,"links":$links}))

  return issues

def repeatedPrefix : Policy :=
  ⟨"modules/repeatedPrefix", "同じ接頭辞のファイルが連携しています。",
    fun ctx => inScopes (ctx.graph.directories, ctx.graph.scope.tests) fun _ files => inspect ctx.graph files⟩

private theorem proper_group (files group : Names) (subset : group.size ≤ files.size)
    (hit : candidate files group = true) : 3 ≤ group.size ∧ group.size < files.size := by
  simp only [candidate, Bool.and_eq_true, decide_eq_true_eq, bne_iff_ne] at hit
  obtain ⟨minimum, different⟩ := hit

  exact ⟨minimum, Nat.lt_of_le_of_ne subset different⟩

end Organization
