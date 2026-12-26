import rules.unused.script

namespace Script

private def hook (name : String) :=
  name.startsWith "use" && ((name.drop 3).front?.all fun char => char.isUpper || char.isDigit)

private def splitUses (item : MethodUse) :=
  let sets := item.selections.filter (!·.isEmpty)
  let count := sets.toList.flatMap (·.toList) |>.eraseDups.length
  !item.published && count > 1 && sets.size > 1 && sets.any (·.size < count)

def checks : List Rule := usageRules ++ [
  ⟨"exports/groupedFunctions", "別々に利用される関数をまとめて公開しています。",
    selectFacts fun
      | .observed (.methods item) => splitUses item
      | _ => false⟩,
  ⟨"naming/hookAlias", "の別名も use で始まる Hook 名にしてください。",
    selectFacts fun
      | .observed (.renamed name target) => hook name && !hook target
      | _ => false⟩,
  ⟨"modules/typeOnlyContract", "contracts.ts には型宣言と型専用の import・export だけを置いてください。",
    selectFacts fun
      | .observed (.moduleFile name typeOnly) => name == "contracts.ts" && !typeOnly
      | _ => false⟩,
  ⟨"react/noContext", "自作の Context を作成せず、必要な値を Props で渡してください。",
    selectFacts fun
      | .observed .contextFactory => true
      | _ => false⟩
]

theorem published_group (item : MethodUse) (external : item.published = true) :
    splitUses item = false := by
  simp only [splitUses, external, Bool.not_true, Array.toList_filter', gt_iff_lt, Bool.false_and, Array.any_filter']

end Script
