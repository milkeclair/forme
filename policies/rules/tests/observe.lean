import rules.tests.conditions

open Lean

namespace TestPath

private def accepts (assertion : String × String) (actual : String) : Certainty := Id.run do
  let (check, expected) := assertion

  if check == "discard" then return .no

  if actual == "?" then return .possible

  let result := match check with
    | "equal" | "notEqual" =>
      if expected == "?" then none
      else if actual == "result" then if check == "equal" then some true else none
      else some (actual != "throw" && ((actual == expected) == (check == "equal")))
    | "error" => some (actual == "error")
    | "noError" => some (actual == "null")
    | "throws" => some (actual == "throw")
    | "noThrow" => some (actual != "throw")
    | _ => none
  let some accepted := result | return .possible

  return if accepted then .yes else .no

private def distinguishes (assertion results : String × String) : Certainty :=
  match accepts assertion results.1, accepts assertion results.2 with
  | .yes, .no => .yes
  | .no, _ | _, .yes => .no
  | _, _ => .possible

private def resolve (inputs : Array String) (literal : String) : String := Id.run do
  if !literal.startsWith "arg:" then return literal

  let some slot := (literal.drop "arg:".length).toString.toNat? | return "?"
  let value := inputs[slot]?.getD "?"

  return if value.startsWith "oneOf:" then "?" else value

private def verification (decision : Guard × String) (call : Invocation) : Certainty := Id.run do
  if call.check == "discard" then return .no

  let (condition, effect) := decision

  if effect == "return" then
    return if call.check == "equal" && call.expected != "?" then .yes else .possible

  let .ok packed := Json.parse effect | return .possible
  let .ok [yes, no] := fromJson? (α := List String) packed | return .possible

  let assertion := (call.check, call.expected)
  let positive := resolve call.inputs yes
  let negative := resolve call.inputs no

  match reaches call.inputs [condition] with
  | .yes => return distinguishes assertion (positive, negative)
  | .no => return distinguishes assertion (negative, positive)
  | .possible => return .possible

private def limitation (decision : Guard × String) (guards : List Guard) : String :=
  if decision.1.domain == "unknown" then
    "分岐条件を引数と定数の比較に変換できません。"
  else if guards.any (·.domain == "unknown") then
    "先行条件または短絡条件の入力を特定できません。"
  else if decision.2 == "none" then
    "分岐の戻り値が同じです。副作用の違いを確認してください。"
  else if decision.2 == "unknown" then
    "分岐から戻り値・例外への影響を特定できません。"
  else "条件を同時に満たす値が存在するか確定できません。"

private def requirement (branch : Branch) (calls : List Invocation) : Guard → Requirement := fun item =>
  -- 短絡して右辺を評価しない場合も、左辺の違いが観測できる入力に限る。
  let guards := branch.guards ++ [item] ++ branch.requires.getD []
  let label := branch.owner ++ " " ++ String.intercalate " ∧ " (guards.map describeGuard)
  let known := if branch.effect == "unknown" || branch.effect == "none" then
      Certainty.possible else Certainty.yes
  let availability := combine known (feasible guards)

  let witnesses := if availability != .yes then [] else calls.map fun call =>
    let hit := reaches call.inputs (guards ++ call.guards)
    Witness.mk hit (if hit == .no then .no else verification (branch.condition, branch.effect) call)

  Requirement.mk label availability witnesses (limitation (branch.condition, branch.effect) guards)

private def byTarget (facts : Array Fact) := Id.run do
  let mut calls : Std.HashMap String (List Invocation) := {}

  for fact in facts do
    let .testCall call := fact.subject | continue

    calls := calls.insert call.target (call :: calls.getD call.target [])

  return calls

def prepare (facts : Array Fact) : Array Fact :=
  let calls := byTarget facts
  facts.filterMap fun fact =>
    match fact.subject with
    | .testBranch branch =>
      let inputs := calls.getD branch.owner []
      let cases := (conditions branch.condition).map (requirement branch inputs)

      some {fact with subject := .testPaths cases}
    | .testCall _ => none
    | _ => some fact

end TestPath
