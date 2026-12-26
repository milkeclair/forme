import rules.modules.layout.classify

open Layout

private def resolveRole (role : Role) (kind : Option String) : Except String Role := do
  let some value := kind | return role
  if role.kind ≠ .unknown then
    let issue := if role.kind.label == value then "不要" else "自動判定と矛盾"
    throw s!"kind は{issue}です。{role.kind.label}（{role.reason}）"

  return ⟨if value == "group" then .group else .unit, s!"設定による指定（{role.reason}）"⟩

private def mixed (kinds : List Kind) := kinds.contains .group && kinds.contains .unit

private def compareSiblings (ctx : Index) (review : Directory × Plan) : Array String := Id.run do
  let (dir, current) := review
  let folder := ctx.folders.getD dir {}
  let mut descriptions := current.siblings.map (fun name => s!"{name}: unit")
  let mut kinds := if descriptions.isEmpty then [] else [Kind.unit]
  let mut errors := #[]

  let compare := folder.children.size + descriptions.size > 1

  for child in folder.children do
    let path := directoryName child
    let kind := ctx.intents[path]?.bind (·.kind)

    if !compare then
      if kind.isSome then errors := errors.push s!"{path} は比較対象がないため kind は不要です。"

      continue

    match resolveRole (plan ctx child).role kind with
    | .error reason => errors := errors.push s!"{path}: {reason}"
    | .ok role =>
      descriptions := descriptions.push s!"{path}: {role.kind.label}（{role.reason}）"
      kinds := role.kind :: kinds

      if role.kind == .unknown then
        errors := errors.push s!"{path} の役割を modules.boundaries の kind と why で指定してください。"

  if mixed kinds then
    errors := errors.push "兄弟の抽象度が一致していません。"

  if errors.isEmpty then return #[]

  return errors ++ descriptions

def reviewLayout (ctx : Index) : Array BoundaryDecision := Id.run do
  let directories := ctx.folders.keys.toArray.qsort fun left right =>
    left.length > right.length || (left.length == right.length && directoryName left < directoryName right)
  let mut decisions := #[]
  let mut invalid : Std.HashSet Directory := {}

  for dir in directories do
    let folder := ctx.folders.getD dir {}

    if folder.children.any invalid.contains then
      invalid := invalid.insert dir
      continue

    let current := plan ctx dir
    let mut errors := current.errors

    if dir.isEmpty && (ctx.intents["."]?.bind (·.kind)).isSome then
      errors := errors.push "ルートには兄弟がないため kind は不要です。"

    if errors.isEmpty then errors := compareSiblings ctx (dir, current)

    if !errors.isEmpty then
      invalid := invalid.insert dir
      decisions := decisions.push (BoundaryDecision.mk (directoryName dir) #[] errors)

  for (name, intent) in ctx.intents do
    if !ctx.folders.contains (parts name) && (intent.kind.isSome || intent.entry.isSome || intent.api.isSome) then
      decisions := decisions.push ⟨name, #[], #["対象ディレクトリに本番実装がありません。"]⟩

  return decisions

def directoryLevel : Rule :=
  ⟨"modules/directoryLevel", "兄弟の役割と設定を確認してください。",
    selectFacts fun
      | .directoryIssue _ => true
      | _ => false⟩

theorem fixed_role (role : Role) (kind : String) (known : role.kind ≠ .unknown) :
    (resolveRole role (some kind)).toOption = none := by
  simp only [resolveRole, ne_eq, known, not_false_eq_true, ↓reduceIte, beq_iff_eq, bind_pure_comp]
  rfl

private theorem mixed_siblings (kinds : List Kind) :
    mixed kinds = true ↔ .group ∈ kinds ∧ .unit ∈ kinds := by
  simp only [mixed, Bool.and_eq_true, List.contains_iff_mem]
