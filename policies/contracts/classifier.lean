namespace Contract

-- グラフ探索の結果を受け取る判定器。任意の候補列でも取りこぼし・余分な出力を許さない。
structure Classifier {Input : Type} (spec : Input → Bool) where
  check : Input → Bool
  correct : ∀ item, check item = spec item
  violation : ∃ item, spec item = true
  accepted : ∃ item, spec item = false

theorem Classifier.output {Input : Type} {spec : Input → Bool} (rule : Classifier spec)
    (items : List Input) : items.filter rule.check = items.filter spec := by
  rw [funext rule.correct]

end Contract
