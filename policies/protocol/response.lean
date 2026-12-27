import registry.verified
import rules.tests.coverage
import rules.proofs
import rules.unused.script
import facts.subject
import Std.Data.HashMap

open Lean

def metadata (item : Verified) : Json :=
  let rule := item.rule
  Json.mkObj [
  ("rule", toJson rule.name),
  ("level", toJson "error"),
  ("message", toJson rule.message)
]

private structure Edit where
  line : Nat
  remove : Bool := false
  deriving ToJson

private def plan (subject : Subject) (line : Option Nat) : Option Edit :=
  match subject with
  | .testGap gap => gap.insert.map fun pos => {line := pos}
  | .spacing _ | .observed (.neighbors _) => line.map fun pos => {line := pos}
  | .observed .extraBlank => line.map fun pos => {line := pos, remove := true}
  | _ => none

private def edits (facts : Array Fact) (items : Array Json) := Id.run do
  let mut changes : Std.HashMap Nat Edit := {}

  for fact in facts do
    let line := items[fact.id]?.bind fun item => (item.getObjValAs? Nat "line").toOption
    let some edit := plan fact.subject line | continue

    if edit.line > 0 then changes := changes.insert fact.id edit

  return changes

private def message (subject : Option Subject) (fallback : String) : String :=
  match subject with
  | some (.observed (.deprecation text)) | some (.observed (.moduleDiff _ text)) => text
  | some (.observed (.postulate name)) => name ++ " は" ++ fallback
  | some (.observed (.proofUses name dependencies)) =>
    let invalid := dependencies.filter (!ProofStyle.trusted.contains ·)
    name ++ " は" ++ fallback ++ " " ++ String.intercalate "、" invalid
  | some (.testPaths paths) => TestPath.describe paths
  | some (.script usage) => Script.message usage fallback
  | some (.observed (.methods item)) => fallback ++ " " ++ String.intercalate ", " item.names.toList
  | some (.observed (.renamed name _)) => name ++ " " ++ fallback
  | _ => fallback

def findings (rules : List Verified) (input : Array Fact × Array Json) : Json :=
  let (facts, items) := input
  let changes := edits facts items
  let subjects := Std.HashMap.ofList (facts.toList.map fun fact => (fact.id, fact.subject))
  Json.arr <| rules.toArray.flatMap fun entry =>
    let rule := entry.rule
    (rule.run facts).map fun id => Json.mkObj [
      ("rule", toJson rule.name),
      ("id", toJson id),
      ("edit", toJson changes[id]?),
      ("message", toJson (message subjects[id]? rule.message))
    ]

private theorem uncertain_unchanged (gap : TestFlow.Gap) (line : Option Nat)
    (unknown : gap.confirmed = false) : plan (.testGap gap) line = none := by
  simp only [plan, TestFlow.Gap.insert, unknown, Bool.false_and, gt_iff_lt, Bool.false_eq_true,
    ↓reduceIte, Option.map_none]

private theorem deletion_only_blank (subject : Subject) (line : Option Nat) (edit : Edit)
    (hit : plan subject line = some edit) (remove : edit.remove = true) :
    subject = .observed .extraBlank := by
  unfold plan at hit
  split at hit <;> simp only [Option.map_eq_some_iff, reduceCtorEq] at hit <;> grind
