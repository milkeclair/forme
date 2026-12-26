import rules.modules.imports.visibility

open Lean

private structure Context where
  view : Visibility.View
  groups : List String
  scopes : Scopes
  intents : Std.HashMap String Intent

private def automatic (context : Context) (use : Operation × String) : Basis := Id.run do
  let (op, caller) := use
  let source := directoryOf caller
  let target := directoryOf op.location

  if target.isPrefixOf source then return .localUse

  let intent := context.intents[directoryName target]?

  if let some api := intent.bind (·.api) then
    if !api.any (matchesName ⟨op.name, op.location⟩) then return .restricted

  if Visibility.includes context.view.aliases (caller, op.location) then return .entry

  if let some exposed := nearestScope context.scopes ⟨source, target⟩ then
    return if exposed.contains op.location then .selected else .internalUse

  if source.isPrefixOf target then return .localUse

  if op.entry then return .entry

  if let some root := boundary context.groups target then
    if target.length == root.length + 1 then return .group

  return .missing

private def explain (basis : Basis) (hasReason : Bool) : Basis :=
  match basis with
  | .missing => if hasReason then .declared else .missing
  | other => other

private def exposure (context : Context) (op : Operation) : Exposure :=
  let target := directoryOf op.location
  let hasReason := context.intents.contains (directoryName target)
  let users := op.users.filterMap fun caller => do
    guard (directoryOf caller != target)
    guard (!Visibility.includes context.view.blocked (caller, op.location))
    let basis := explain (automatic context (op, caller)) hasReason

    return ⟨caller, basis⟩

  ⟨op.name, op.location, users⟩

private def restrictions (intent : Intent) (functions : Array Exposure) : Array String := Id.run do
  if intent.kind.isSome || intent.entry.isSome || intent.api.isSome then return #[]

  if functions.isEmpty then
    return #["本番の公開関数がありません。ディレクトリまたは不要になった設定を確認してください。"]

  if functions.any (fun fn => fn.users.any (·.basis == .declared)) then return #[]

  return #["設計意図が必要な参照がありません。不要な設定を削除してください。"]

private def violation : Basis → Option String
  | .internalUse => some "独立して選択される操作を経由せず、その内部実装を参照しています。"
  | .restricted => some "api の公開範囲外から関数を利用しています。"
  | .missing => some "分離の根拠が不足しています。利用元にまとめるか、modules.boundaries に why を指定してください。"
  | _ => none

private def problems (intent : Option Intent) (functions : Array Exposure) :=
  let errors := (intent.map (restrictions · functions)).getD #[]
  let reasons := functions.flatMap fun fn => fn.users.map (·.basis)
  let order : Array Basis := #[.internalUse, .restricted, .missing]
  errors ++ (order.filter reasons.contains).filterMap violation

private theorem violation_iff (basis : Basis) :
    (violation basis).isSome = true ↔
      basis = .internalUse ∨ basis = .restricted ∨ basis = .missing := by
  cases basis <;> simp only [violation, Option.isSome_none, Option.isSome_some, reduceCtorEq,
    Bool.false_eq_true, or_self, or_true, true_or]

def reviewBoundaries (surface : Surface) (view : Visibility.View) : Array BoundaryDecision := Id.run do
  let scopes := dispatchScopes surface.declarations.selectors
  let intents := Std.HashMap.ofList (surface.intents.toList.map fun item => (item.directory, item))
  let context : Context := ⟨view, surface.groups, scopes, intents⟩
  let mut directories := surface.intents.map (·.directory)
  let mut grouped : Std.HashMap String (Array Exposure) := {}

  for op in surface.declarations.functions do
    let directory := directoryName (directoryOf op.location)

    if !grouped.contains directory && !intents.contains directory then
      directories := directories.push directory

    let functions := grouped.getD directory #[]
    grouped := grouped.insert directory (functions.push (exposure context op))

  return directories.filterMap fun directory => do
    let functions := grouped.getD directory #[]
    let intent := intents[directory]?
    guard (intent.isSome || functions.any (fun fn => !fn.users.isEmpty))

    return ⟨directory, functions, problems intent functions⟩

def operationBoundary : Rule :=
  ⟨"modules/operationBoundary", "モジュールの境界を確認してください。",
   selectFacts fun
    | .moduleBoundary decision => !decision.errors.isEmpty
    | _ => false⟩

theorem reason_preserves_violation (basis : Basis) (hasReason : Bool)
    (violation : basis ∈ [Basis.internalUse, .restricted]) :
    explain basis hasReason = basis := by
  simp only [List.mem_cons, List.not_mem_nil, or_false] at violation
  rcases violation with rfl | rfl <;> rfl

theorem reason_requires_gap (basis : Basis) (changed : explain basis true ≠ basis) :
    basis = .missing := by
  cases basis <;> simp only [explain, ne_eq, not_true_eq_false, ↓reduceIte, reduceCtorEq,
      not_false_eq_true] at changed
  rfl
