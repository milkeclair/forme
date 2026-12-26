import specifications.biome
import rules.biome

namespace Registry

def biome : { table : Lean.Json // table = Specification.biome } :=
  ⟨Biome.table, by rfl⟩

end Registry
