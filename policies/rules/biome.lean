import rules.functions.limits
import rules.naming.booleanPrefix
import rules.types.comparison
import rules.spacing.adjacency

open Lean

namespace Biome

-- 単体のプラグインからはプロセスを起動できないため、有限の入力をビルド時に評価する。
private def kinds : List StatementKind := [.plain, .control, .returning]

private def pairs (check : Adjacency → Bool) :=
  kinds.flatMap fun before => kinds.filterMap fun after =>
    if check ⟨before, after⟩ then some (before.label ++ "/" ++ after.label) else none

private def utilities := [
  "ReturnType", "Parameters", "ConstructorParameters", "InstanceType", "Partial",
  "Required", "Readonly", "Record", "Pick", "Omit",
  "Exclude", "Extract", "NonNullable", "Awaited", "ThisParameterType",
  "OmitThisParameter", "ThisType", "Uppercase", "Lowercase", "Capitalize",
  "Uncapitalize", "NoInfer"
]

private def timers :=
  ["", "window.", "globalThis."].flatMap fun owner =>
    ["setTimeout", "setInterval"].map (owner ++ ·)

def table := json% {
  "syntax":{
    "classes":["JS_CLASS_DECLARATION","JS_CLASS_EXPRESSION","JS_CLASS_EXPORT_DEFAULT_DECLARATION"],
    "imports":["JS_IMPORT_CALL_EXPRESSION"],
    "mutable":"let",
    "allowedAssertion":"const",
    "nestedUtilities":$utilities
  },
  "names":{
    "boolean":$("^(" ++ String.intercalate "|" flagPrefixes ++ ")[A-Z]"),
    "timers":$timers,
    "milliseconds":["Ms","_MS"]
  },
  "exports":{"allowedCounts":[true,true],"exception":"default"},
  "allowedParents":$((List.range (Limits.nestingLimit + 1)).map fun count => !Limits.tooDeep count),
  "allowedFields":$((List.range (inlineLimit + 1)).map fun count => decide (count ≤ inlineLimit)),
  "beforeReturn":$(pairs SpacingPolicy.beforeReturn),
  "aroundControl":$(pairs SpacingPolicy.aroundControl)
}

end Biome
