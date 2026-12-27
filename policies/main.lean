import registry.biome
import registry.files
import rules.modules.fileCycles
import protocol.request
import protocol.response
import registry.entries
import registry.organization

open Lean

private def analyze (input : Json) : Except String Json := do
  let items ← input.getObjValAs? (Array Json) "facts"
  let facts ← decode items
  let surface ← input.getObjValAs? (Option Surface) "review"
  let view := (surface.map fun inputSurface =>
    Visibility.resolve ⟨inputSurface.declarations.files, inputSurface.declarations.inactive⟩ facts).getD ⟨facts, {}, {}⟩
  let decisions := (surface.map (reviewBoundaries · view)).getD #[]
  let layout := (surface.map fun inputSurface => reviewLayout (Layout.index inputSurface (view, decisions))).getD #[]
  let issues := layout.mapIdx fun index issue =>
    Fact.mk (items.size + decisions.size + index) (.directoryIssue issue)
  let checks := decisions.mapIdx fun index decision =>
    Fact.mk (items.size + index) (.moduleBoundary decision)

  return Json.mkObj [
    ("diagnostics", findings Registry.allRules (view.facts ++ checks ++ issues, items)),
    ("fileCycles", toJson (fileCycles facts)),
    ("tests", json% {"paths":$(TestPath.observations facts), "gaps":$(TestFlow.observations facts)}),
    ("layout", toJson layout),
    ("outcomes", toJson (Organization.outcomes (surface.bind (·.declarations.inventory)))),
    ("organization", toJson ((surface.map Organization.review).getD #[] ++
      FileRoles.review (surface.bind (·.declarations.inventory)))),
    ("decisions", toJson decisions)
  ]

def main (args : List String) : IO Unit := do
  if args == ["--biome"] then
    IO.println Registry.biome.val.compress

    return

  if args == ["--catalog"] then
    IO.println (Json.mkObj [
      ("common", toJson ((Registry.common.map metadata) ++ Organization.catalog ++ FileRoles.catalog)),
      ("typescript", toJson (Registry.typescript.map metadata)),
      ("lean", toJson (Registry.lean.map metadata)),
      ("go", toJson (Registry.go.map metadata))
    ]).compress

    return

  let input ← IO.ofExcept (Json.parse (← (← IO.getStdin).readToEnd))

  if args == ["--explain"] then
    IO.println (← IO.ofExcept (analyze input)).compress
  else
    let items ← IO.ofExcept (fromJson? input)
    let facts ← IO.ofExcept (decode items)
    IO.println (findings Registry.allRules (facts, items)).compress
