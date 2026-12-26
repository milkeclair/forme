import specifications.structure
import rules.files.calls

open Lean

namespace FileRoles

private structure Group where
  nodes : Names
  callers : Names
  helpers : Names
  receivers : Names
  uncertain : Bool

private def components (edges : Index × Index) (names : Names) :=
  SCC.scc (ordered names) fun key =>
    let adjacent := (members edges.1 key).union (members edges.2 key)
    adjacent.toList.filter names.contains

private def dedicated (isVisible : Bool) (users : Names × Names) :=
  !isVisible && !users.1.isEmpty && users.2.isEmpty

private def summarize (sources : Std.HashMap String Routine × Index) (input : Names × Index) : Option Group := Id.run do
  let (nodes, indirect) := input
  let mut callers : Names := {}
  let mut helpers : Names := {}
  let mut receivers : Names := {}

  for key in nodes do
    let item := sources.1[key]!
    let users := members sources.2 key
    let outside := users.filter (!nodes.contains ·)
    callers := callers.union outside

    if !item.receiver.isEmpty then receivers := receivers.insert item.receiver

    if dedicated item.visible (users, outside) then
      helpers := helpers.insert key

  let owners := nodes.toList.flatMap fun key => (members indirect key).toList
  let isExternal := owners.any fun owner => !nodes.contains owner
  let hasEntry := owners.any fun owner => nodes.toList.any (sourcePath · != sourcePath owner)

  if (callers.isEmpty && !hasEntry) || helpers.isEmpty then return none

  return some ⟨nodes, callers, helpers, receivers, isExternal⟩

private def observe (pair : Group × Group) : Structure.Groups :=
  let (left, right) := pair
  ⟨left.callers.toList.any right.callers.contains, left.receivers.toList.any right.receivers.contains,
    !left.helpers.isEmpty && !right.helpers.isEmpty⟩

private def evidence (nodes : Std.HashMap String Routine) (group : Group) : Json :=
  json% {"members":$(describe nodes group.nodes),
    "callers":$(describe nodes group.callers),
    "helpers":$(describe nodes group.helpers)}

private def finding (nodes : Std.HashMap String Routine) (pair : Group × Group) : Finding := Id.run do
  let (left, right) := pair
  let isUncertain := left.uncertain || right.uncertain
  let reason := if isUncertain then "間接参照があり、呼び出し元と専用性を確定できません。" else
    let labels := fun group => String.intercalate "、" ((describe nodes group).map (·.name))
    s!"別々の利用元を持つ処理群が同居しています。専用関数は {labels left.helpers} と {labels right.helpers} です。"
  let groups := #[evidence nodes left, evidence nodes right]

  return ⟨reason, json% {"groups":$groups}, isUncertain⟩

private abbrev Candidate := Structure.Candidate .responsibilities Finding

private def inspect (graph : Graph) (input : Names × Index) : Option Candidate := Id.run do
  let (names, indirect) := input
  let mut groups := []
  let mut pending := none

  for items in components (graph.forward, graph.reverse) names do
    let some group := summarize (graph.nodes, graph.reverse) (Std.HashSet.ofList items, indirect) | continue

    for previous in groups do
      let signal := observe (previous, group)

      if !Structure.expected .responsibilities signal then continue

      let result : Candidate := ⟨signal, fun _ => finding graph.nodes (previous, group)⟩

      if !previous.uncertain && !group.uncertain then return some result

      pending := some result

    groups := group :: groups

  return pending

def responsibilities (graph : Graph) : Std.HashMap String Candidate := Id.run do
  let mut indirect : Index := {}
  let mut results : Std.HashMap String Candidate := {}

  for site in graph.sites do
    if !site.direct || !graph.nodes.contains site.owner then
      indirect := add indirect (site.target, site.owner)

  for (file, names) in graph.files do
    let some result := inspect graph (names, indirect) | continue
    results := results.insert file result

  return results

private theorem helper_private (visible : Bool) (users outside : Names)
    (hit : dedicated visible (users, outside) = true) :
    visible = false ∧ users.isEmpty = false ∧ outside.isEmpty = true := by
  simp only [dedicated, Bool.and_eq_true, Bool.not_eq_true'] at hit
  obtain ⟨⟨hidden, used⟩, localOnly⟩ := hit

  exact ⟨hidden, used, localOnly⟩

private theorem independent_groups (left right : Group)
    (hit : Structure.expected .responsibilities (observe (left, right)) = true) :
    (∀ name ∈ left.callers.toList, right.callers.contains name = false) ∧
    (∀ name ∈ left.receivers.toList, right.receivers.contains name = false) := by
  simp only [Structure.expected, observe, decide_eq_true_eq, List.any_eq_false, Bool.not_eq_true] at hit

  exact ⟨hit.1, hit.2.1⟩

end FileRoles
