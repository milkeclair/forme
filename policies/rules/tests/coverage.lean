import facts.subject

open Lean

namespace TestPath

def combine : Certainty → Certainty → Certainty
  | .no, _ | _, .no => .no
  | .yes, .yes => .yes
  | _, _ => .possible

def strength (call : Witness) := combine call.reaches call.verifies

def missing (path : Requirement) : Bool :=
  path.feasible == .yes && path.calls.all (fun call => strength call == .no)

def coverage : Rule :=
  ⟨"tests/pathCoverage", "分岐を通る入力と、その結果を検証するテストを追加してください。",
    selectFacts fun
      | .testPaths paths => paths.any missing
      | _ => false⟩

def confirmed (path : Requirement) : Bool :=
  path.feasible == .yes && path.calls.any (fun call => strength call == .yes)

def status (path : Requirement) : String :=
  if path.feasible == .no then "excluded"
  else if confirmed path then "valid"
  else if missing path then "violation"
  else "unknown"

private def reason (path : Requirement) : String :=
  if path.feasible == .no then "先行条件または型の範囲と両立しません。"
  else if path.feasible == .possible then path.uncertainty
  else if confirmed path then "同じ呼び出しで入力と検証を確認しました。"
  else if missing path then
    if path.calls.any (·.reaches == .yes) then "この入力の結果を独立した期待値で検証してください。"
    else "この条件を満たすテスト入力と期待値を追加してください。"
  else if path.calls.any (fun call => call.reaches == .yes && call.verifies == .possible) then
    "両経路で検証の成否が変わるか特定できません。期待値と失敗の伝播を確認してください。"
  else "到達する入力を確定できません。定数のテストケースを追加してください。"

def describe (paths : List Requirement) : String :=
  String.intercalate " / " <| (paths.filter missing).map fun path =>
    path.label ++ " — " ++ reason path

def observations (facts : Array Fact) : Array Json := facts.flatMap fun fact =>
  match fact.subject with
  | .testPaths paths => paths.toArray.map fun path =>
    json% {"id":$(fact.id), "condition":$(path.label), "status":$(status path), "reason":$(reason path)}
  | _ => #[]

end TestPath
