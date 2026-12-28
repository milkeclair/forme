import specifications.basic
import specifications.modules
import specifications.sequence
import specifications.spacing
import specifications.usage

namespace Specification

def catalog := [
  fileSize, arguments, boolean, functions, phases, tests, declarations,
  properties, unusedInput, single, operations, directory, vague, wordCount,
  duplicates, chains, wrapper, privateAccess, ancestor, cycles,
  packages, callable, testOnly, results, depth, aliasType, matching,
  deprecated, suppression, tidy, contained, props, source, binding,
  member, dependencies, methodGroup, renamed, typesOnly, contextFactory,
  conclusion, hypothesis, simplification, returning, control, branches, blanks,
  noAxiom, trustedAxioms, pathCoverage, inlineObject, booleanName
]

-- 一覧外の名前には違反例が存在しないため、登録用の証明を構成できない。
def lookup (name : String) : Contract.Specification :=
  (catalog.find? (·.name == name)).getD ⟨name, fun _ => []⟩

end Specification
