namespace Contract

structure UpperBound (limit : Nat) (check : Nat → Bool) : Prop where
  accepted : check limit = false
  rejected : check (limit + 1) = true
  monotonic : ∀ smaller larger, smaller ≤ larger → check smaller = true → check larger = true

theorem UpperBound.exactly {limit : Nat} {check : Nat → Bool} (proof : UpperBound limit check)
    (size : Nat) : check size = true ↔ limit < size := by
  constructor
  · intro hit
    apply Nat.lt_of_not_ge
    intro small
    have bad : check limit = true := proof.monotonic size limit small hit
    rw [proof.accepted] at bad

    contradiction

  · intro large

    exact proof.monotonic (limit + 1) size large proof.rejected

-- 上限変更で新たに拒否する範囲と許可に戻る範囲を方向別に固定する。
theorem tightened (oldLimit newLimit size : Nat) :
    (¬ oldLimit < size ∧ newLimit < size) ↔ newLimit + 1 ≤ size ∧ size ≤ oldLimit := by
  omega

theorem relaxed (oldLimit newLimit size : Nat) :
    (oldLimit < size ∧ ¬ newLimit < size) ↔ oldLimit + 1 ≤ size ∧ size ≤ newLimit := by
  omega

end Contract
