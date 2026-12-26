import Lean.Data.Json

open Lean

namespace Specification

-- 単体の Biome に渡す公開形式。判定表を作る側の計算・列挙順には依存しない。
def biome := json% {
  "syntax":{
    "classes":["JS_CLASS_DECLARATION","JS_CLASS_EXPRESSION","JS_CLASS_EXPORT_DEFAULT_DECLARATION"],
    "imports":["JS_IMPORT_CALL_EXPRESSION"],
    "mutable":"let",
    "allowedAssertion":"const",
    "nestedUtilities":$([
      "ReturnType", "Parameters", "ConstructorParameters", "InstanceType", "Partial",
      "Required", "Readonly", "Record", "Pick", "Omit", "Exclude", "Extract", "NonNullable",
      "Awaited", "ThisParameterType", "OmitThisParameter", "ThisType", "Uppercase", "Lowercase",
      "Capitalize", "Uncapitalize", "NoInfer"
    ])
  },
  "names":{
    "boolean":"^(is|has|can|should|will|did|was|needs)[A-Z]",
    "timers":$(["setTimeout","setInterval","window.setTimeout","window.setInterval",
      "globalThis.setTimeout","globalThis.setInterval"]),
    "milliseconds":["Ms","_MS"]
  },
  "exports":{"allowedCounts":[true,true],"exception":"default"},
  "allowedParents":$([true,true,true]),
  "allowedFields":$([true,true,true,true,true]),
  "beforeReturn":$(["plain/returning","control/returning","returning/returning"]),
  "aroundControl":$(["plain/control","control/plain","control/control","control/returning","returning/control"])
}

end Specification
