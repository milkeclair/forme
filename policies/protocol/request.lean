import rules.spacing.testPhases
import rules.tests.observe
import facts.tree
import facts.scope

open Lean

-- Go と TypeScript の既存の送信形式を保ち、判定には用途別に分けて渡す。
private def dependency (item : Json) : Except String Dependency := do
  return ⟨← fromJson? item, ← item.getObjValAs? Bool "sourceGenerated",
    ← item.getObjValAs? Visibility "visibility", ← item.getObjValAs? Bool "test",
    ← item.getObjValAs? Bool "typeOnly"⟩

private def decodeSubject (item : Json) : Except String Subject := do
  match ← item.getObjValAs? String "kind" with
  | "sourceUse" => return .script (.source (← fromJson? item))
  | "bindingUse" => return .script (.binding (← fromJson? item))
  | "memberUse" => return .script (.member (← fromJson? item))
  | "packageUse" => return .script (.packageRef (← fromJson? item))
  | "methods" => return .observed (.methods (← fromJson? item))
  | "renamed" => return .observed (.renamed (← item.getObjValAs? String "name") (← item.getObjValAs? String "target"))
  | "moduleFile" => return .observed (.moduleFile (← item.getObjValAs? String "name") (← item.getObjValAs? Bool "typeOnly"))
  | "contextFactory" => return .observed .contextFactory
  | "result" => return .observed (.result (← fromJson? item))
  | "flag" => return .observed (.flag (← item.getObjValAs? String "name"))
  | "inlineFields" => return .observed (.inlineFields (← item.getObjValAs? Nat "count"))
  | "depth" => return .observed (.depth (← item.getObjValAs? Nat "parents"))
  | "alias" => return .observed (.alias (← fromJson? item))
  | "matching" => return .observed (.matching (← fromJson? item))
  | "props" => return .observed (.props (← item.getObjValAs? Nat "properties") (← item.getObjValAs? Bool "repeated"))
  | "overlap" => return .observed (.overlap (← item.getObjValAs? Nat "source") (← item.getObjValAs? Nat "target"))
  | "deprecation" =>
    let detail := (item.getObjValAs? String "message").toOption
    let name := (item.getObjValAs? String "name").toOption.getD ""

    return .observed (.deprecation (detail.getD (name ++ " は非推奨です。")))
  | "moduleDiff" => return .observed (.moduleDiff (← item.getObjValAs? Nat "status") (← item.getObjValAs? String "diff"))
  | "suppression" => return .observed .suppression
  | "postulate" => return .observed (.postulate (← item.getObjValAs? String "name"))
  | "proofUses" =>
    let name ← item.getObjValAs? String "name"
    let dependencies ← item.getObjValAs? (List String) "dependencies"

    return .observed (.proofUses name dependencies)
  | "conclusion" => return .observed (.conclusion (← item.getObjValAs? Nat "depth"))
  | "hypothesis" => return .observed (.hypothesis (← item.getObjValAs? Bool "typed"))
  | "simplify" => return .observed (.simplify (← item.getObjValAs? Bool "onlyFlag"))
  | "extraBlank" => return .observed .extraBlank
  | "neighbors" => return .observed (.neighbors (← fromJson? item))
  | "packageUsage" => return .packageUsage (← fromJson? item)
  | "functionUsage" => return .functionUsage (← fromJson? item)
  | "file" => return .file (← fromJson? item)
  | "identifier" => return .identifier (← fromJson? item)
  | "function" => return .function ⟨← item.getObjValAs? String "key",
      ← item.getObjValAs? Nat "parameters", ← item.getObjValAs? Bool "hasFixedParameters",
      ← fromJson? item⟩

  | "call" => return .call (← fromJson? item)
  | "testBranch" => return .testBranch (← fromJson? item)
  | "testCall" => return .testCall (← fromJson? item)
  | "testLine" => return .testLine (← fromJson? item)
  | "spacing" => return .spacing (← fromJson? item)
  | "shape" => return .shape (← fromJson? item)
  | "forward" => return .forward (← fromJson? item)
  | "import" => return .dependency (← dependency item)
  | "fileImport" =>
    let edge ← dependency item
    let files : FileLink := ⟨edge.path.source, edge.path.target⟩
    let path := { edge.path with
      files := some files
      source := directoryName (directoryOf files.source)
      target := directoryName (directoryOf files.target) }

    return .dependency {edge with path}

  | "helper" => return .helper (← fromJson? item)
  | kind => throw s!"未知の判定対象です: {kind}"

def decode (items : Array Json) : Except String (Array Fact) :=
  (TestPath.prepare ∘ TestFlow.prepare) <$> items.filterMapM fun item => do
    let id ← item.getObjValAs? Nat "id"
    let subject ← (decodeSubject item).mapError fun reason => s!"fact {id}: {reason}"
    let generated ← item.getObjValAs? Bool "sourceGenerated"

    return if inScope generated subject then some ⟨id, subject⟩ else none
