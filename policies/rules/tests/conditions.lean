import rules.tests.coverage
import Lean.Data.Json

open Lean
namespace TestPath

def numeric (value : String) : Option JsonNumber := do
  guard (value.startsWith "n:")
  let .num number ← (Json.parse (value.drop 2).toString).toOption | none

  return number

private def relation (op : String) (order : Ordering) : Option Bool :=
  match op with
  | "<" => some order.isLT
  | ">" => some order.isGT
  | "<=" => some !order.isGT
  | ">=" => some !order.isLT
  | "==" => some order.isEq
  | "!=" => some !order.isEq
  | _ => none

private def typeName (input : String) : String :=
  if input.startsWith "n:" then "s:number"
  else if input.startsWith "s:" then "s:string"
  else if input == "true" || input == "false" then "s:boolean"
  else if input == "undefined" then "s:undefined"
  else if input == "null" then "s:object"
  else "?"

def matchesValue (guard : Guard) (raw : String) : Certainty := Id.run do
  let input := if guard.domain == "typeof" then typeName raw else raw

  if input == "?" || guard.value == "?" || guard.op == "?" then return .possible

  let result := match numeric input, numeric guard.value with
    | some left, some right => relation guard.op (compare left right)
    | _, _ =>
      let isEqual := if guard.value == "nullish" then input == "null" || input == "undefined"
        else input == guard.value

      if guard.op == "==" then some isEqual
      else if guard.op == "!=" then some !isEqual
      else none
  let some hit := result | return .possible

  return if hit == guard.truth then .yes else .no

-- 候補の一部だけが条件を満たす場合、その条件だけを未確定にする。
private def matchesInput (item : Guard) (input : String) : Certainty := Id.run do
  if !input.startsWith "oneOf:" then return matchesValue item input

  let .ok packed := Json.parse (input.drop "oneOf:".length).toString | return .possible
  let .ok values := fromJson? (α := List String) packed | return .possible

  if values.isEmpty then return .possible

  let results := values.map (matchesValue item)

  if results.all (· == .yes) then return .yes

  if results.all (· == .no) then return .no

  return .possible

def reaches (inputs : Array String) (guards : List Guard) : Certainty :=
  guards.foldl (fun found item =>
    combine found (matchesInput item (inputs[item.slot]?.getD "?"))) .yes

private def inRange (domain : String) (value : Int) : Bool := Id.run do
  let isUnsigned := domain.startsWith "uint"

  if isUnsigned && value < 0 then return false

  let width := (domain.drop (if isUnsigned then 4 else 3)).toString.toNat?
  let some bits := width | return true

  if ![8, 16, 32, 64].contains bits then return false

  let limit : Int := 2 ^ (if isUnsigned then bits else bits - 1)

  return decide (-limit ≤ value ∧ value < limit)

private def integral (domain literal : String) : Option Int := do
  guard (domain.startsWith "int" || domain.startsWith "uint")
  let value ← numeric literal
  guard (value.exponent == 0)

  return value.mantissa

def conditions (item : Guard) : List Guard :=
  if ["<", ">", "<=", ">="].contains item.op then
    match integral item.domain item.value with
    | some limit => [limit-1, limit, limit+1].map fun sample =>
        {item with op := "==", value := s!"n:{sample}", truth := true}
    | none => ["<", "==", ">"].map fun op => {item with op, truth := true}
  else if item.op == "==" || item.op == "!=" then
    [item, {item with truth := !item.truth}]
  else [item]

private def examples (domain literal : String) : List String :=
  match integral domain literal with
  | some limit => [limit-1, limit, limit+1].filterMap fun sample =>
      if inRange domain sample then some s!"n:{sample}" else none
  | none =>
    match domain with
    | "bool" => ["true", "false"]
    | "string" => [literal, "s:", "s:x"]
    | "typeof" => ["true", "null", "undefined", "s:", "n:0"]
    | "nullish" => ["undefined", "null", "s:x"]
    | "number" =>
      match numeric literal with
      | some number => [literal, s!"n:{number.mantissa+1}", s!"n:{number.mantissa-1}",
          s!"n:{number.mantissa.natAbs+1}", s!"n:-{number.mantissa.natAbs+1}"]
      | none => []
    | _ => []

private def possibleSlot (items : List Guard) : Certainty := Id.run do
  if items.any (fun item => item.op == "?" || item.value == "?" || item.domain == "unknown") then
    return .possible

  let samples := items.flatMap (fun item => examples item.domain item.value)

  if samples.any (fun sample => items.all (fun item => matchesValue item sample == .yes)) then
    return .yes

  -- 整数では各比較点とその隣がすべての区間を代表する。実数の開区間は保留する。
  if items.all (fun item => (integral item.domain item.value).isSome || item.domain == "bool") then return .no

  if items.any (fun item => item.value != "nullish" &&
      ((item.op == "==" && item.truth) || (item.op == "!=" && !item.truth)) &&
      items.any (fun other => matchesValue other item.value == .no)) then return .no

  return .possible

def feasible (guards : List Guard) : Certainty :=
  let slots := (guards.map (·.slot)).eraseDups
  slots.foldl (fun certainty slot =>
    combine certainty (possibleSlot (guards.filter (·.slot == slot)))) .yes

def describeGuard (item : Guard) : String :=
  let value := if item.value.startsWith "n:" then (item.value.drop 2).toString
    else if item.value.startsWith "s:" then (toJson (item.value.drop 2).toString).compress
    else item.value
  let subject := if item.domain == "typeof" then "typeof 引数" else "引数"
  let text := s!"{subject}{item.slot + 1} {item.op} {value}"

  if item.op == "?" then "条件不明"
  else if item.truth then text else "!(" ++ text ++ ")"

end TestPath
