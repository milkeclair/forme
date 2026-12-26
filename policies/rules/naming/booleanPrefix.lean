import facts.subject

def flagPrefixes := ["is", "has", "can", "should", "will", "did", "was", "needs"]

private def prefixed (name : String) :=
  flagPrefixes.any fun word =>
    name.startsWith word && (name.drop word.length).front?.any Char.isUpper

def booleanPrefix : Rule :=
  ⟨"naming/booleanPrefix", "真偽値には is、has、can、should などの接頭辞を付けてください。",
    selectFacts fun
      | .observed (.flag name) => !prefixed name
      | _ => false⟩
