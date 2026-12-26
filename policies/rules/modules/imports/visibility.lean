import rules.modules.imports.privateImport
import rules.modules.imports.noAncestorImport

namespace Visibility

abbrev Routes := Std.HashSet (String × String)

structure View where
  facts : Array Fact
  blocked : Routes
  aliases : Routes

private def route (edge : ImportPath) : String × String :=
  match edge.files with
  | some link => (link.source, link.target)
  | none => (directoryName (parts edge.source), directoryName (parts edge.target))

def includes (routes : Routes) (reference : String × String) : Bool :=
  let (caller, target) := reference
  routes.contains (sourcePath caller, sourcePath target) ||
  routes.contains (directoryName (directoryOf caller), directoryName (directoryOf target))

-- 実装や再公開を持つ親を越えて内部ファイルを直接参照することはできない。
private def transparent (walls : Std.HashSet Directory) (edge : ImportPath) : Bool :=
  let target := parts edge.target
  let root := commonParent (parts edge.source) target
  (boundary edge.groups target).isNone &&
    !(List.range target.length).any (fun depth => depth > root.length && walls.contains (target.take depth))

private def forwarded (files : Array SourceUnit) : Std.HashMap String (Array String) := Id.run do
  let mut table : Std.HashMap String (Array String) := {}

  for file in files do
    let origins := file.exports.filterMap fun item =>
      let origin := sourcePath item.location
      if origin == file.path then none else some origin
    table := table.insert file.path origins

  return table

structure Sources where
  files : Array SourceUnit
  inactive : Array String

def resolve (source : Sources) (facts : Array Fact) : View := Id.run do
  let walls := source.files.foldl (fun set file =>
    if file.body || !file.exports.isEmpty then set.insert (directoryOf file.path) else set)
    (Std.HashSet.ofList (source.inactive.toList.map directoryOf))
  let publicFiles := source.files.foldl (fun set file =>
    if file.exports.isEmpty then set else set.insert file.path) (∅ : Std.HashSet String)
  let aliases := forwarded source.files
  let mut result : View := ⟨#[], {}, {}⟩

  for fact in facts do
    let .dependency edge := fact.subject |
      result := {result with facts := result.facts.push fact}
      continue
    let isAncestor := importsAncestor (parts edge.path.source) (parts edge.path.target)
    let isExposed := edge.typeOnly || edge.path.files.all (fun link => publicFiles.contains link.target)
    let isTransparent := isAncestor || (isExposed && transparent walls edge.path)
    let visible := if isTransparent then {edge.visibility with declared := true} else edge.visibility
    let resolved := {edge with visibility := visible}

    let key := route edge.path
    result := {result with facts := result.facts.push ⟨fact.id, .dependency resolved⟩}

    if isAncestor || hidden resolved then
      result := {result with blocked := result.blocked.insert key}
    else
      for origin in aliases.getD key.2 #[] do
        result := {result with aliases := result.aliases.insert (key.1, origin)}

  return result

end Visibility

-- 禁止された参照だけで到達する子は兄弟の数にも含めない。
def Visibility.reachable (files : Array SourceUnit) (view : Visibility.View) : Array SourceUnit := Id.run do
  if view.blocked.isEmpty then return files

  let mut live : Std.HashSet String := {}

  for file in files do
    if file.root then
      live := (live.insert file.path).insert (directoryName (directoryOf file.path))

  let mut links : Std.HashMap String (List String) := {}

  for fact in view.facts do
    let .dependency edge := fact.subject | continue
    if edge.typeOnly || edge.test then continue

    let (source, target) := Visibility.route edge.path

    if !view.blocked.contains (source, target) then
      links := links.insert source (target :: links.getD source [])

  let mut pending := live.toList

  for _ in [:links.size + 1] do
    if pending.isEmpty then break

    let batch := pending
    pending := []

    for source in batch do
      for target in links.getD source [] do
        if live.contains target then continue

        live := live.insert target
        pending := target :: pending

  return files.filter fun file =>
    live.contains file.path || live.contains (directoryName (directoryOf file.path))
