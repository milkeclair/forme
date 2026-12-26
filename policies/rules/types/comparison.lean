import facts.subject

private def minimumFields := 3

private def duplicate (pair : ShapePair) :=
  !pair.exposed && pair.identical && pair.properties >= minimumFields

def duplicateShape : Rule :=
  ⟨"types/duplicateShape", "同じ項目を持つ型を統合してください。",
    selectFacts fun
      | .observed (.matching pair) => duplicate pair
      | _ => false⟩

private def overlap (source target : Nat) :=
  target >= minimumFields && source > target && source - target <= 2

def overlappingShape : Rule :=
  ⟨"types/overlappingShape", "共通項目を持つ型の定義を再利用してください。",
    selectFacts fun
      | .observed (.overlap source target) => overlap source target
      | _ => false⟩

def redundantAlias : Rule :=
  ⟨"types/redundantAlias", "非公開の単純な別名を元の型に置き換えてください。",
    selectFacts fun
      | .observed (.alias item) => !item.exposed && item.simple && !item.generic
      | _ => false⟩

theorem duplicate_iff (pair : ShapePair) :
    duplicate pair = true ↔ pair.exposed = false ∧ pair.identical = true ∧ 3 ≤ pair.properties := by
  simp only [duplicate, minimumFields, ge_iff_le, Bool.and_eq_true, Bool.not_eq_true', decide_eq_true_eq, and_assoc]

theorem overlap_iff (source target : Nat) :
    overlap source target = true ↔ 3 ≤ target ∧ (source = target + 1 ∨ source = target + 2) := by
  simp only [overlap, gt_iff_lt, minimumFields, ge_iff_le, Bool.and_eq_true, decide_eq_true_eq]
  omega

def inlineLimit := 4

private def inlineCandidate (properties : Nat) (isRepeated : Bool) :=
  properties <= inlineLimit && !(isRepeated && properties >= minimumFields)

def inlineProps : Rule :=
  ⟨"react/inlineProps", "はこのコンポーネントだけで使うため、引数に直接記述してください。",
    selectFacts fun
      | .observed (.props count repeated) => inlineCandidate count repeated
      | _ => false⟩

theorem prefer_shared_type (count : Nat) (width : count ≥ minimumFields) :
    inlineCandidate count true = false := by
  simp only [inlineCandidate, width, decide_true, Bool.true_and, Bool.not_true, Bool.and_false]

def inlineObject : Rule :=
  ⟨"types/inlineObject", "5項目以上の匿名構造体には名前を付けてください。",
    selectFacts fun
      | .observed (.inlineFields count) => count > inlineLimit
      | _ => false⟩
