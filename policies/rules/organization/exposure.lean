import rules.organization.graph

namespace Organization

-- 同じファイル内の別々の関数が入口と補助処理を使う場合は二重利用とは扱わない。
private def clients (ctx : Context) : Index := Id.run do
  let mut users : Index := {}

  for file in ctx.declarations.files ++ ctx.input.scope.tests do
    for link in file.links do
      let caller := sourcePath link.owner
      let target := sourcePath link.target

      if !(members ctx.graph.runtime caller).contains target then continue

      users := add users (link.target, link.owner)

  return users

private def inspect (ctx : Context) : Array (Structure.Candidate .exposed Problem) := Id.run do
  let users := clients ctx
  let mut issues := #[]

  for target in users.keys.mergeSort do
    if ctx.graph.scope.roots.contains (sourcePath target) then continue

    let inside := fun (name : String) => directoryOf name == directoryOf target
    let (localUses, external) := (ordered (members users target)).partition inside
    let [entry] := localUses | continue
    let callers := members users entry

    let shared := external.countP callers.contains

    let isIndependent := callers.toList.any fun name => !inside name && !external.contains name

    issues := issues.push ⟨⟨external.length, shared, isIndependent⟩, fun _ =>
      Problem.mk target
      s!"{entry} とその内部処理を同じ宣言から直接利用しています。入口への集約を確認してください。"
      (json% {"entry":$entry,"target":$target,"callers":$external})⟩

  return issues

def exposedImplementation : Policy .exposed :=
  ⟨"入口と内部処理の二重利用です。", inspect⟩

end Organization
