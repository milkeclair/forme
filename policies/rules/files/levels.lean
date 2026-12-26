import specifications.structure
import rules.files.calls

open Lean

namespace FileRoles

private structure Components where
  key : Std.HashMap String String := {}
  groups : Index := {}
  next : Index := {}
  edges : Std.HashMap (String × String) CallSite := {}

-- 再帰群の内部に上下関係を付けない。複数ファイルにまたがる群には所属を仮定しない。
private def collapse (graph : Graph) : Components := Id.run do
  let groups := SCC.scc graph.nodes.keys fun key => (members graph.forward key).toList
  let mut result : Components := {}

  for group in groups do
    let first :: _ := group.mergeSort precedes | continue

    if group.any (fun key => sourcePath key != sourcePath first) then continue

    for key in group do
      result := {result with key := result.key.insert key first}

    result := {result with groups := result.groups.insert first (Std.HashSet.ofList group)}

  for site in graph.sites do
    if !site.direct then continue

    let some start := result.key[site.owner]? | continue
    let some finish := result.key[site.target]? | continue

    if start == finish then continue

    let edge := (start, finish)

    if let some previous := result.edges[edge]? then
      if precedes previous.use site.use then continue

    result := {result with next := add result.next edge, edges := result.edges.insert edge site}

  return result

-- 同じファイル内の近道で、外を経由する経路を消さないようにする。
private def route (next : Index) (starts : Names) : Option (List String) := Id.run do
  let mut pending := (ordered starts).toArray.map fun key => [key]
  let mut visited : Names := {}
  let mut index := 0

  while index < pending.size do
    let path := pending[index]!
    index := index + 1
    let current :: rest := path | continue

    for target in ordered (members next current) do
      if starts.contains target then
        if !rest.isEmpty then return some (target :: path).reverse

        continue

      if visited.contains target then continue

      visited := visited.insert target
      pending := pending.push (target :: path)

  return none

private def directEdge (parts : Components) (edge : String × String) :=
  parts.edges[edge]?.any fun site =>
    site.direct && parts.key[site.owner]? == some edge.1 && parts.key[site.target]? == some edge.2

private def observe (parts : Components) (path : List String) : Structure.Route :=
  match path.head?, path.getLast? with
  | some first, some last =>
    ⟨first != last, sourcePath first == sourcePath last,
      path.tail.any (fun name => sourcePath name != sourcePath first),
      (path.zip path.tail).all (directEdge parts)⟩

  | _, _ => ⟨false, false, false, false⟩

private def explain (nodes : Std.HashMap String Routine) (trace : Components × List String) : Finding :=
  let (parts, path) := trace
  let groups := path.map fun key => describe nodes (members parts.groups key)
  let labels := groups.map fun group =>
    String.intercalate " / " (group.map (·.name))
  let calls := (path.zip path.tail!).map fun edge => parts.edges[edge]!
  ⟨s!"別ファイルを経由して同じファイルの別の処理に戻ります。{String.intercalate " → " labels}",
    json% {"groups":$groups, "calls":$calls}, false⟩

def levels (graph : Graph) : Std.HashMap String (Structure.Candidate .levels Finding) := Id.run do
  let parts := collapse graph
  let mut results : Std.HashMap String (Structure.Candidate .levels Finding) := {}

  for (file, names) in graph.files do
    let starts := names.filter parts.groups.contains

    if starts.size < 2 then continue

    if let some path := route parts.next starts then
      results := results.insert file ⟨observe parts path, fun _ => explain graph.nodes (parts, path)⟩

  return results

private theorem path_evidence (parts : Components) (path : List String)
    (hit : Structure.expected .levels (observe parts path) = true) :
    ∃ first last, path.head? = some first ∧ path.getLast? = some last ∧ first ≠ last ∧
      sourcePath first = sourcePath last ∧ (∃ name ∈ path.tail, sourcePath name ≠ sourcePath first) ∧
      ∀ edge ∈ path.zip path.tail, directEdge parts edge = true := by
  unfold observe at hit
  split at hit
  · next first last start finish =>
    simp only [Structure.expected, decide_eq_true_eq, bne_iff_ne, beq_iff_eq, List.any_eq_true, List.all_eq_true] at hit
    obtain ⟨different, same, outside, edges⟩ := hit

    exact ⟨first, last, start, finish, different, same, outside, edges⟩

  · contradiction

end FileRoles
