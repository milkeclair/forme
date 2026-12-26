import rules.modules.layout.index

namespace Layout

inductive Kind where
  | group | unit | unknown
  deriving DecidableEq, Repr

def Kind.label : Kind → String
  | .group => "group"
  | .unit => "unit"
  | .unknown => "未確定"

structure Role where
  kind : Kind
  reason : String

structure Member where
  item : Binding
  children : Nat
  external : Bool
  composed : Bool

structure Plan where
  role : Role
  siblings : Array String := #[]
  errors : Array String := #[]

private def classify (folder : Folder) (selection : Bool × Array Member) : Role := Id.run do
  let (selected, entries) := selection

  if selected then return ⟨.unknown, "引数で複数の子を選択"⟩

  if !entries.isEmpty then
    if entries.size > 1 || folder.flags.forwarded then return ⟨.unknown, "子の集約と独自の入口が共存"⟩

    if let some entry := entries[0]? then
      if entry.children > 1 && !entry.composed then
        return ⟨.unknown, "複数の子を利用し、共通の結果を確認できない"⟩

    return ⟨.unit, "公開入口が子を利用"⟩

  if folder.flags.root && folder.flags.body then return ⟨.unit, "本番の起動地点"⟩

  if folder.children.isEmpty then return ⟨.unit, "独立した実装"⟩

  if folder.flags.body then return ⟨.unknown, "実装と子が併存し、集約方法が不明"⟩

  if folder.children.size > 1 then return ⟨.group, "複数の子の公開範囲を集約"⟩

  return ⟨.unknown, "子が1件で集約の意図が不明"⟩

private def validate (members : Array Member) (intent : Intent) : Array String := Id.run do
  let mut errors := #[]

  for name in intent.api.getD [] do
    if (members.filter fun member => matchesName member.item name).size != 1 then
      errors := errors.push s!"api の {name} を一意に解決できません。"

  if let some api := intent.api then
    if !api.isEmpty && errors.isEmpty && members.all (fun member => api.any (matchesName member.item)) then
      errors := errors.push "全ての公開宣言を含むため api は不要です。"

  for name in intent.entry.getD [] do
    let [member] := members.toList.filter (fun member => matchesName member.item name)
      | errors := errors.push s!"entry の {name} を一意に解決できません。ファイル名#宣言名で指定してください。"
        continue
    if !member.external && intent.api.isNone then
      errors := errors.push s!"entry の {name} は外部に公開されていません。"

    if member.children == 0 then
      errors := errors.push s!"entry の {name} は子の機能を利用していません。"

    if let some api := intent.api then
      if !api.any (matchesName member.item) then
        errors := errors.push s!"entry の {name} は api の公開範囲外です。"

  return errors

def plan (ctx : Index) (dir : Directory) : Plan := Id.run do
  let folder := ctx.folders.getD dir {}
  let intent := ctx.intents[directoryName dir]?
  let members := folder.bindings.map fun item =>
    let children := (childrenUsed ctx.calls item).size
    let isComposed := children > 1 && (ctx.results.getD item.location #[]).any (fun result =>
      (childrenUsed ctx.calls {item with location := result}).size == children)
    Member.mk item children (folder.flags.root || folder.external.contains item.location) isComposed
  let api := intent.bind (·.api)
  let visible := members.filter fun member =>
    (api.map (·.any (matchesName member.item))).getD member.external

  let configured := intent.bind (·.entry)
  let mut errors := (intent.map (validate members)).getD #[]
  let candidates := visible.filter (·.children > 0)
  let isAutomatic := visible.size == 1 && !candidates.isEmpty

  if isAutomatic && configured.isSome then
    errors := errors.push "唯一の公開入口を特定できるため entry は不要です。"

  if !isAutomatic && configured.isNone && !candidates.isEmpty then
    let names := candidates.toList.map (fun member => bindingKey member.item)
    errors := errors.push s!"子を利用する宣言 {String.intercalate ", " names} のうち親の入口を entry と why で指定してください。"

  let isEntry := fun (member : Member) =>
    isAutomatic || (configured.getD []).any (matchesName member.item)
  let entries := (if configured.isSome then members else visible).filter isEntry
  let siblings := visible.filterMap fun member =>
    if isEntry member then none else some (bindingKey member.item)
  let role := classify folder (ctx.scopes.contains dir, entries)

  return ⟨role, siblings, errors⟩

end Layout
