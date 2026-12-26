import specifications.limits

open Contract

namespace Specification

def fileSize := criterion "files/lineCount" fun
  | .file size => size.lines > lines
  | _ => false

def arguments := criterion "functions/parameterObject" fun
  | .function info => !info.hasFixedParameters && info.parameters > parameters
  | _ => false

def boolean := criterion "functions/booleanArgument" fun
  | .call item => item.boolean && item.arguments > 1
  | _ => false

def depth := criterion "functions/nesting" fun
  | .observed (.depth count) => count > nesting
  | _ => false

def results := criterion "functions/returnCount" fun
  | .observed (.result item) => item.count - item.trailingError.toNat > returns
  | _ => false

def properties := criterion "types/propertyCount" fun
  | .shape item =>
    match item.role with
    | .model => item.properties > modelFields
    | .input | .output => item.properties > signatureFields
    | .usage => false
  | _ => false

def unusedInput := criterion "functions/excessiveInput" fun
  | .shape item => item.unused >= 3 && item.unused < item.properties
  | _ => false

def matching := criterion "types/duplicateShape" fun
  | .observed (.matching item) => !item.exposed && item.identical && item.properties >= 3
  | _ => false

def aliasType := criterion "types/redundantAlias" fun
  | .observed (.alias item) => !item.exposed && item.simple && !item.generic
  | _ => false

def contained := criterion "types/overlappingShape" fun
  | .observed (.overlap source target) => target >= 3 && source > target && source - target <= 2
  | _ => false

def props := criterion "react/inlineProps" fun
  | .observed (.props count repeated) => count <= inlineFields && !(repeated && count >= 3)
  | _ => false

def inlineObject := criterion "types/inlineObject" fun
  | .observed (.inlineFields count) => count > inlineFields
  | _ => false

def booleanName := criterion "naming/booleanPrefix" fun
  | .observed (.flag name) =>
    !["is", "has", "can", "should", "will", "did", "was", "needs"].any fun word =>
      name.startsWith word && (name.drop word.length).front?.any Char.isUpper
  | _ => false

end Specification
