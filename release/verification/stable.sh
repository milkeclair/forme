#!/usr/bin/env bash
set -euo pipefail

base=$(git rev-parse --verify --end-of-options "${1:?比較元のブランチ名またはコミットを指定してください}^{commit}")
root=policies/specifications
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

git cat-file -e "$base:$root/catalog.lean"
git diff --name-status "$base" -- policies/contracts policies/facts policies/registry "$root" release/verification >"$work/files"
if [[ -s "$work/files" ]]; then
  {
    echo '### 規約の仕様・証明義務と登録の変更'
    echo '対象の仕様と証明義務を個別にレビューしてください。'
    echo '~~~'
    cat "$work/files"
    echo '~~~'
  } | tee -a "${GITHUB_STEP_SUMMARY:-/dev/null}"
fi

# 旧仕様のうち、名前付き上限の数値だけを新しい値に置換した比較対象を作る。
# 仕様そのものから実装を参照すると独立性の検査で止まる。
git show "$base:$root/limits.lean" >"$work/limits"
touch "$work/ranges"
while read -r keyword name assign bound rest; do
  [[ "$keyword" == def && "$name" =~ ^[a-zA-Z][a-zA-Z0-9]*$ && "$assign" == ':=' && "$bound" =~ ^[0-9]+$ && -z "$rest" ]] || continue
  old=$(awk -v key="$name" '$1=="def" && $2==key && $3==":=" && $4~/^[0-9]+$/ && NF==4 {print $4}' "$work/limits")
  [[ -n "$old" && "$old" != "$bound" ]] || continue
  sed -E "s/^def $name := $old$/def $name := $bound/" "$work/limits" >"$work/next"
  mv "$work/next" "$work/limits"
  echo "上限 $name の変更 $old → $bound" | tee -a "${GITHUB_STEP_SUMMARY:-/dev/null}"
  cat >>"$work/ranges" <<LEAN
example (size : Nat) : (¬ $old < size ∧ $bound < size) ↔ $bound + 1 ≤ size ∧ size ≤ $old :=
  Contract.tightened $old $bound size
example (size : Nat) : ($old < size ∧ ¬ $bound < size) ↔ $old + 1 ≤ size ∧ size ≤ $bound :=
  Contract.relaxed $old $bound size
LEAN
done <"$root/limits.lean"

{
  printf 'import main\nopen Structure\nnamespace Previous\n'
  sed '/^import /d' "$work/limits"
  for unit in basic spacing usage modules sequence catalog structure biome; do
    git show "$base:$root/$unit.lean" | sed '/^import /d'
    echo
  done
  echo 'end Previous'
  cat "$work/ranges"
  cat <<'LEAN'
example : (Previous.Specification.catalog.map fun spec => (Specification.lookup spec.name).reports) =
    Previous.Specification.catalog.map (·.reports) := by rfl
example : Structure.expected = Previous.Structure.expected := by rfl
example : Specification.biome = Previous.Specification.biome := by rfl
LEAN
} >"$work/Stable.lean"

cd policies
lake env lean -DwarningAsError=true "$work/Stable.lean" || {
  echo 'proofs/stableSpec 旧仕様と一致しない判定があります。' >&2
  exit 1
}
