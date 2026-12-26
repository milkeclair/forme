import facts.subject

-- 生成物を経由する循環は手書き側にも影響するため、依存辺は残す。
def inScope (isGenerated : Bool) (subject : Subject) : Bool :=
  match subject with
  | .script _ | .dependency _ | .packageUsage _ | .functionUsage _ => true
  | _ => !isGenerated

theorem authored_in_scope (subject : Subject) : inScope false subject = true := by
  cases subject <;> rfl

theorem generated_keeps_references (subject : Subject) :
    inScope true subject = true ↔
      (∃ use, subject = .script use) ∨
      (∃ edge, subject = .dependency edge) ∨
      (∃ pkg, subject = .packageUsage pkg) ∨
      (∃ fn, subject = .functionUsage fn) := by
  cases subject <;> simp only [inScope, Bool.not_true, Bool.false_eq_true, reduceCtorEq,
      exists_false, or_self, Subject.script.injEq, Subject.packageUsage.injEq, exists_eq', or_false, or_true,
      Subject.functionUsage.injEq, Subject.dependency.injEq]
