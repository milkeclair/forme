import specifications.catalog

structure Verified where
  rule : Rule
  evidence : Contract.Evidence (Specification.lookup rule.name) rule

def verified {spec : Contract.Specification} {rule : Rule}
    (proof : Contract.Evidence spec rule)
    (registered : Specification.lookup rule.name = spec := by rfl) : Verified :=
  ⟨rule, registered.symm ▸ proof⟩
