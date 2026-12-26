import facts.subject

namespace Script

private def unusedSource (item : SourceUse) :=
  if item.shipped then item.support else !(item.support && item.tested)

private def missing (item : ExportUse) :=
  item.shipped && !item.published && !item.referenced

private def toolPackages := ["@biomejs/biome", "typescript", "@milkeclair/forme"]

private def unusedPackage (item : PackageUse) :=
  !toolPackages.contains item.name && !item.imported &&
    (if item.name.startsWith "@types/" then !item.typeUse else !item.configured && !item.command)

def usageRules : List Rule := [
  ⟨"unused/files", "どの入口からも参照されていません。",
    selectFacts fun
      | .script (.source item) => unusedSource item
      | _ => false⟩,
  ⟨"unused/exports", "参照されていません。",
    selectFacts fun
      | .script (.binding item) => missing item
      | _ => false⟩,
  ⟨"unused/exportMembers", "本番から参照されていません。",
    selectFacts fun
      | .script (.member item) => missing item
      | _ => false⟩,
  ⟨"unused/dependencies", "の利用が見つかりません。",
    selectFacts fun
      | .script (.packageRef item) => unusedPackage item
      | _ => false⟩
]

def message (usage : ScriptUsage) (fallback : String) : String :=
  let testOnly := "テストからのみ参照されています。"
  match usage with
  | .source item =>
    if item.shipped then "本番コードからテスト用ファイルを参照しています。"
    else if item.tested then testOnly else fallback
  | .binding item | .member item => item.name ++ " は" ++ if item.tested then testOnly else fallback
  | .packageRef item => item.name ++ " " ++ fallback

theorem support_file (item : SourceUse) (support : item.support = true) :
    unusedSource item = true ↔ item.shipped = true ∨ item.tested = false := by
  cases reach : item.shipped <;>
    simp only [unusedSource, reach, Bool.false_eq_true, ↓reduceIte, support, Bool.true_and,
      Bool.not_eq_eq_eq_not, Bool.not_true, false_or, true_or]

theorem exported_unused (item : ExportUse) :
    missing item = true ↔ item.shipped = true ∧ item.published = false ∧ item.referenced = false := by
  simp only [missing, Bool.and_eq_true, Bool.not_eq_true', and_assoc]

end Script
