import facts.subject
import Std.Data.HashMap
import Std.Data.HashSet

private structure FileGraph where
  sources : Array String := #[]
  imports : Std.HashMap String (Array String) := {}

private def fileGraph (facts : Array Fact) (isTest : Bool) : FileGraph := Id.run do
  let mut graph : FileGraph := {}

  for fact in facts do
    let .dependency dependency := fact.subject | continue
    let some link := dependency.path.files | continue
    if dependency.typeOnly || dependency.test != isTest then continue

    let targets := graph.imports.getD link.source #[]

    if targets.isEmpty then graph := { graph with sources := graph.sources.push link.source }

    if !targets.contains link.target then
      graph := { graph with imports := graph.imports.insert link.source (targets.push link.target) }

  return graph

private structure Search where
  visited : Std.HashSet String := {}
  cycles : Array (Array String) := #[]

private structure Visit where
  graph : FileGraph
  path : Array String
  search : Search
  file : String

-- 既に訪れた頂点のうち、現在の経路上に残っているものだけが循環を閉じる。
private def visit (step : Visit) : Nat → Search
  | 0 => step.search
  | depth + 1 => Id.run do
    let ⟨graph, path, search, file⟩ := step

    if search.visited.contains file then
      let some start := path.findIdx? (· == file) | return search
      let cycle := (path.extract start path.size).push file

      return { search with cycles := search.cycles.push cycle }

    let next := { search with visited := search.visited.insert file }
    let targets := graph.imports.getD file #[]

    return targets.foldl (fun acc target => visit ⟨graph, path.push file, acc, target⟩ depth) next

private def closedPath (graph : FileGraph) (cycle : Array String) :=
  let path := cycle.toList
  cycle.size > 1 && path.head? == path.getLast? &&
    (path.zip path.tail).all fun (source, target) =>
      (graph.imports.getD source #[]).contains target

private def scan (graph : FileGraph) : Array (Array String) :=
  -- 同じ頂点を再訪した時点で探索を止めるので、出発点数に最後の1辺を足せば十分。
  let depth := graph.sources.size + 1
  let search := graph.sources.foldl (fun acc file => visit ⟨graph, #[], acc, file⟩ depth) {}
  search.cycles.filter (closedPath graph)

def fileCycles (facts : Array Fact) :=
  scan (fileGraph facts (isTest := false)) ++ scan (fileGraph facts (isTest := true))

private theorem cycle_edges (graph : FileGraph) (cycle : Array String)
    (reported : cycle ∈ scan graph) :
    cycle.size > 1 ∧ cycle.toList.head? = cycle.toList.getLast? ∧
    ∀ link ∈ cycle.toList.zip cycle.toList.tail,
      (graph.imports.getD link.1 #[]).contains link.2 = true := by
  have valid : closedPath graph cycle = true := (Array.mem_filter.mp reported).2
  simp only [closedPath, Bool.and_eq_true, decide_eq_true_eq, beq_iff_eq, List.all_eq_true] at valid
  obtain ⟨⟨length, closed⟩, edges⟩ := valid

  exact ⟨length, closed, edges⟩
