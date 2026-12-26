import facts.path

def hidden (dependency : Dependency) : Bool := Id.run do
  if dependency.sourceGenerated || dependency.visibility.entry || dependency.visibility.declared then
    return false

  let source := parts dependency.path.source
  let target := parts dependency.path.target
  let groups := dependency.path.groups

  match boundary groups target with
  | none =>
    -- 共通の親の直下までは公開入口として扱う。
    let (_, targetSuffix) := diverge source target

    return targetSuffix.length > 1

  | some root =>
    let owner := target.take (root.length + 1)
    let isSameModule := owner.isPrefixOf source && boundary groups source == some root

    return target != owner && !isSameModule

def privateImport : Rule :=
  ⟨"modules/privateImport", "別モジュールの内部実装への参照です。公開入口を使ってください。",
    selectFacts fun
      | .dependency dependency => hidden dependency
      | _ => false⟩

theorem public_entry_exempt (dependency : Dependency) (entry : dependency.visibility.entry = true)
    (id : Nat) : privateImport.run #[⟨id, .dependency dependency⟩] = #[] := by
  simp only [privateImport]
  refine reject_single _ ⟨id, .dependency dependency⟩ ?_
  change hidden dependency = false
  simp only [hidden, entry, Bool.or_true, Bool.true_or, ↓reduceIte, Id.run_pure]

theorem generated_import_exempt (dependency : Dependency)
    (generated : dependency.sourceGenerated = true) (id : Nat) :
    privateImport.run #[⟨id, .dependency dependency⟩] = #[] := by
  simp only [privateImport]
  refine reject_single _ ⟨id, .dependency dependency⟩ ?_
  change hidden dependency = false
  simp only [hidden, generated, Bool.true_or, ↓reduceIte, Id.run_pure]

theorem declared_import_exempt (dependency : Dependency)
    (declared : dependency.visibility.declared = true) (id : Nat) :
    privateImport.run #[⟨id, .dependency dependency⟩] = #[] := by
  simp only [privateImport]
  refine reject_single _ ⟨id, .dependency dependency⟩ ?_
  change hidden dependency = false
  simp only [hidden, declared, Bool.or_true, ↓reduceIte, Id.run_pure]
