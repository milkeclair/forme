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
    let isSeparator := [' ', '.', '_', '-'].contains current
    let prev := word.toList.getLast?.getD ' '
    let next := chars[index+1]?.getD ' '
    let isBoundary := current.isUpper && (prev.isLower || prev.isDigit || (prev.isUpper && next.isLower))

    if (isSeparator || isBoundary) && !word.isEmpty then
      result := word.toLower :: result
      word := ""

    if !isSeparator then word := word.push current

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

private def inspect (graph : Graph) (files : Names) : Array (Structure.Candidate .repeated Problem) := Id.run do
  let groups := buckets files
  let mut reported : Names := {}
  let mut issues := #[]
  let sorted := groups.keys.mergeSort fun left right =>
    (left.splitOn " ").length > (right.splitOn " ").length ||
    ((left.splitOn " ").length == (right.splitOn " ").length && left < right)

  for key in sorted do
    let group := members groups key

    let isBlocked := group.toList.any (fun file => reported.contains file || graph.scope.roots.contains file)
    let links := connections graph group
    let possible : Structure.PrefixGroup := ⟨group.size, files.size, isBlocked, links.isSome⟩

    -- 最長の接頭辞を採用した場合だけ、共有ファイルを後続の候補から外す。
    if Structure.expected .repeated possible then reported := reported.union group

    let names := ordered group
    let dir := folder (names.headD "")

    issues := issues.push ⟨possible, fun _ =>
      Problem.mk dir
      s!"「{key}」で始まる{group.size}ファイルが依存・併用でつながっています。{String.intercalate "、" names}"
      (json% {"prefix":$key,"files":$names,"links":$(links.getD [])})⟩

  return issues

def repeatedPrefix : Policy .repeated :=
  ⟨"同じ接頭辞のファイルが連携しています。",
    fun ctx => inScopes (ctx.graph.directories, ctx.graph.scope.tests) fun _ files => inspect ctx.graph files⟩

end Organization
