import specifications.structure

namespace Detectors
open Structure

def width : Detector .width where
  check := fun count => decide (count > 10)
  correct := by
    intro count
    simp only [expected, gt_iff_lt, Nat.succ_le_iff]

  violation := ⟨11, by decide⟩
  accepted := ⟨10, by decide⟩

def owners : Detector .owners where
  check := fun count => decide (count > 1)
  correct := by
    intro count
    simp only [expected, gt_iff_lt, Nat.succ_le_iff]

  violation := ⟨2, by decide⟩
  accepted := ⟨1, by decide⟩

def repeated : Detector .repeated where
  check := fun group => group.count >= 3 && group.count < group.total &&
    !group.published && group.linked
  correct := by
    intro group
    apply Bool.eq_iff_iff.mpr
    simp only [ge_iff_le, Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_eq_eq_not, Bool.not_true, and_assoc,
      expected, Bool.decide_and, Bool.decide_eq_false, Bool.decide_eq_true]

  violation := ⟨⟨3, 4, false, true⟩, by decide⟩
  accepted := ⟨⟨3, 4, false, false⟩, by decide⟩

def scattered : Detector .scattered where
  check := fun (active, declared) => if declared then !active else active
  correct := by
    rintro ⟨active, declared⟩
    cases active <;> cases declared <;> rfl

  violation := ⟨(true, false), by decide⟩
  accepted := ⟨(true, true), by decide⟩

def exposed : Detector .exposed where
  check := fun uses => uses.external > 0 && uses.shared == uses.external && uses.independent
  correct := by
    intro item
    apply Bool.eq_iff_iff.mpr
    simp only [gt_iff_lt, Bool.and_eq_true, decide_eq_true_eq, beq_iff_eq, and_assoc, expected, Bool.decide_and,
      Bool.decide_eq_true]

  violation := ⟨⟨2, 2, true⟩, by decide⟩
  accepted := ⟨⟨2, 1, true⟩, by decide⟩

def aggregate : Detector .aggregate where
  check := fun path => path.known && path.built > 0 && path.sources >= 2 && path.types == 1
  correct := by
    intro item
    apply Bool.eq_iff_iff.mpr
    simp only [gt_iff_lt, ge_iff_le, Bool.and_eq_true, decide_eq_true_eq, and_assoc, beq_iff_eq, expected,
      Bool.decide_and, Bool.decide_eq_true]

  violation := ⟨⟨true, 1, 2, 1⟩, by decide⟩
  accepted := ⟨⟨false, 1, 2, 1⟩, by decide⟩

def levels : Detector .levels where
  check := fun path => path.different && path.sameFile && path.outside && path.direct
  correct := by
    intro item
    apply Bool.eq_iff_iff.mpr
    simp only [Bool.and_eq_true, and_assoc, expected, Bool.decide_and, Bool.decide_eq_true]

  violation := ⟨⟨true, true, true, true⟩, by decide⟩
  accepted := ⟨⟨true, true, true, false⟩, by decide⟩

def responsibilities : Detector .responsibilities where
  check := fun groups => !groups.sharedCaller && !groups.sharedReceiver && groups.dedicated
  correct := by
    intro item
    apply Bool.eq_iff_iff.mpr
    simp only [Bool.and_eq_true, Bool.not_eq_eq_eq_not, Bool.not_true, and_assoc, expected, Bool.decide_and,
      Bool.decide_eq_false, Bool.decide_eq_true]

  violation := ⟨⟨false, false, true⟩, by decide⟩
  accepted := ⟨⟨false, true, true⟩, by decide⟩

end Detectors
