import rules.organization.graph

namespace Organization

-- 別の入口で探索を止め、複数の起点から到達できる実装を共有として残す。
private def trace (outgoing : Index) (entries : Names) : Index := Id.run do
  let mut owners : Index := {}

  for entry in entries do
    let mut pending := [entry]

    while !pending.isEmpty do
      let node :: rest := pending | break
      pending := rest

      for file in members outgoing node do
        if folder file != folder entry || entries.contains file then continue

        if (members owners file).contains entry then continue

        owners := add owners (file, entry)
        pending := file :: pending

  return owners

private structure Group where
  entry : String
  exclusive : List String
  dependencies : List (String × String)
  deriving Lean.ToJson

private def description (group : Group) :=
  group.entry ++ " → " ++ String.intercalate "、" group.exclusive

private def exclusiveOwner (owners : Names) : Option String :=
  match owners.toList with
  | [entry] => some entry
  | _ => none

private def inspect (graph : Graph) (files : Names) : Array Group := Id.run do
  let entries := files.filter fun file =>
    graph.scope.roots.contains file || graph.scope.entries.contains file || (members graph.incoming file).toList.any (!files.contains ·)
  let owners := trace graph.outgoing entries
  let mut groups : Index := {}
  let mut unknown : Names := {}

  for file in files do
    if entries.contains file then continue

    let sources := members owners file

    if sources.isEmpty then unknown := unknown.insert file

    if let some entry := exclusiveOwner sources then
      groups := add groups (entry, file)

  let mut results := #[]

  for entry in ordered entries do
    let group := members groups entry

    if group.size < 2 then continue

    if group.toList.any (fun file => (members graph.incoming file).toList.any unknown.contains) then
      continue

    let dependencies := (ordered group).flatMap fun file =>
      let outside := (members graph.outgoing file).filter fun target =>
        files.contains target && !group.contains target

      (ordered outside).map (file, ·)
    results := results.push ⟨entry, ordered group, dependencies⟩

  return results

def mixedOwnership : Policy :=
  ⟨"modules/mixedOwnership", "複数の入口の専用実装が混在しています。",
    fun ctx => inScopes (ctx.graph.directories, ctx.graph.scope.tests) fun dir files =>
      let groups := inspect ctx.graph files
      if groups.size < 2 then #[] else
        #[⟨dir, s!"{groups.size}つの入口の専用実装が混在しています。{String.intercalate "\n  " (groups.toList.map description)}",
          json% {"owners":$groups}⟩]⟩

private theorem single_owner (owners : Names) (entry : String)
    (assigned : exclusiveOwner owners = some entry) : owners.toList = [entry] := by
  unfold exclusiveOwner at assigned
  split at assigned
  · next name same =>
    have equal : name = entry := Option.some.inj assigned

    rw [same, equal]

  · contradiction

end Organization
