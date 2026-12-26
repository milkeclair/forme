import facts.subject

def deprecatedApi : Rule :=
  ⟨"deprecated/api", "は非推奨です。",
    selectFacts fun
      | .observed .deprecation => true
      | _ => false⟩

def noSuppression : Rule :=
  ⟨"comments/noSuppression", "コメントで診断を抑制できません。",
    selectFacts fun
      | .observed .suppression => true
      | _ => false⟩
