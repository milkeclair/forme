import rules.functions.limits
import rules.types.comparison
import rules.spacing.adjacency

open Lean

namespace Biome

-- 単体のプラグインからはプロセスを起動できないため、有限の入力をビルド時に評価する。
private def kinds : List StatementKind := [.plain, .control, .returning]

private def pairs (check : Adjacency → Bool) :=
  kinds.flatMap fun before => kinds.filterMap fun after =>
    if check ⟨before, after⟩ then some (before.label ++ "/" ++ after.label) else none

def table := json% {
  "allowedParents":$((List.range (Limits.nestingLimit + 1)).map fun count => !Limits.tooDeep count),
  "allowedFields":$((List.range (inlineLimit + 1)).map fun count => decide (count ≤ inlineLimit)),
  "beforeReturn":$(pairs SpacingPolicy.beforeReturn),
  "aroundControl":$(pairs SpacingPolicy.aroundControl)
}

end Biome
