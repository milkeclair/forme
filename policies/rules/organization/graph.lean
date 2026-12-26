import specifications.structure
import facts.tree

open Lean

namespace Organization

abbrev Names := Std.HashSet String

abbrev Index := Std.HashMap String Names

structure Scope where
  roots : Names := {}
  tests : Names := {}
  entries : Names := {}

structure Graph where
  directories : Index := {}
  scope : Scope := {}
  incoming : Index := {}
  outgoing : Index := {}
  runtime : Index := {}

def folder (file : String) := directoryName (directoryOf file)

def members (index : Index) (key : String) := index.getD key {}

def add (index : Index) (link : String × String) : Index :=
  index.insert link.1 ((members index link.1).insert link.2)

def ordered (names : Names) := names.toList.mergeSort

def graphOf (source : Inventory) : Graph := Id.run do
  let files := Std.HashSet.ofList source.files.toList
  let tests := source.scope.tests
  let names := Std.HashSet.ofList (tests.toList.map (·.path))
  let entries := Std.HashSet.ofList ((tests.filter (·.root)).toList.map (·.path))

  let scope : Scope := ⟨Std.HashSet.ofList source.scope.roots.toList, names, entries⟩
  let mut graph : Graph := {scope}

  for file in files do
    graph := {graph with directories := add graph.directories (folder file, file)}

  for edge in source.edges do
    let ⟨fromFile, target, runtime⟩ := edge

    if fromFile == target || !files.contains fromFile || !files.contains target then continue

    -- テストから本番への参照で、本番の所有者や公開範囲が変わるのを防ぐ。
    if names.contains fromFile != names.contains target then continue

    graph := {graph with
      incoming := add graph.incoming (target, fromFile)
      outgoing := add graph.outgoing (fromFile, target)
      runtime := if runtime then add graph.runtime (fromFile, target) else graph.runtime}

  return graph

structure Problem where
  file : String
  message : String
  evidence : Json

structure Context where
  graph : Graph
  input : Inventory
  declarations : Declarations
  separations : Array Separation

structure Policy (kind : Structure.Kind) where
  message : String
  candidates : Context → Array (Structure.Candidate kind Problem)

def inFolders {Item : Type} (folders : Index) (inspect : String → Names → Array Item) :=
  folders.keys.mergeSort.toArray.flatMap fun dir => inspect dir (members folders dir)

def inScopes {Item : Type} (groups : Index × Names) (inspect : String → Names → Array Item) :=
  let (folders, testFiles) := groups
  inFolders folders fun dir files =>
    let tests := files.filter testFiles.contains
    let production := files.filter (!testFiles.contains ·)
    inspect dir production ++ inspect dir tests

end Organization
