#!/usr/bin/env bash
# Upload the issue specs (*.md) directly in this folder to GitHub, then move
# them to archive/. From then on the GitHub issue is the master copy.
# AGENTS.md (alongside) describes the format.
#
# Usage:
#   gh auth login                      # once
#   ./import_issues.sh --dry-run       # check files and show the plan; offline
#   ./import_issues.sh                 # create and update issues, then archive
#   ./import_issues.sh --pull UC-28    # copy an open issue here to edit it
# Options:
#   --repo OWNER/REPO   (default: gravitas-tauri/eidetic-pedantry)
#   --delay SECONDS     pause after each write (default: 1)
#
# A closed issue is never changed. issue-map.json records ID -> issue number.
# Needs: bash 3.2+, gh, jq, git.
set -euo pipefail

REPO="gravitas-tauri/eidetic-pedantry"
MODE=run
PULL=""
DELAY=1
DIR="$(cd "$(dirname "$0")" && pwd)"
MAP="$DIR/issue-map.json"
ARCHIVE="$DIR/archive"
# Issues created earlier from bootstrap/use-cases.md; read only.
BOOTSTRAP_MAP="$DIR/bootstrap/issue-map.json"

die() { echo "Error: $*" >&2; exit 1; }

while [ $# -gt 0 ]; do
  case "$1" in
    --dry-run) MODE=dry ;;
    --pull) [ $# -ge 2 ] || die "--pull needs an ID or issue number"; MODE=pull; PULL="$2"; shift ;;
    --repo) [ $# -ge 2 ] || die "--repo needs a value"; REPO="$2"; shift ;;
    --delay) [ $# -ge 2 ] || die "--delay needs a value"; DELAY="$2"; shift ;;
    -h|--help) sed -n '2,17p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) die "unknown option: $1" ;;
  esac
  shift
done

command -v jq >/dev/null || die "jq is not installed"
command -v git >/dev/null || die "git is not installed"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

trim() { sed 's/^[[:space:]]*//; s/[[:space:]]*$//'; }

# Print the number recorded for ID $2 in map file $1, or nothing.
map_get() {
  [ -f "$1" ] || return 0
  local repo
  repo="$(jq -r '.repo' "$1")" || die "cannot read $1"
  [ "$repo" = "$REPO" ] || return 0
  jq -r --arg id "$2" '.issues[$id] // empty' "$1"
}

map_set() {
  [ -f "$MAP" ] || jq -n --arg repo "$REPO" '{repo: $repo, issues: {}}' > "$MAP"
  jq --arg id "$1" --argjson n "$2" '.issues[$id] = $n' "$MAP" > "$TMP/map.json"
  cp "$TMP/map.json" "$MAP"
}

if [ -f "$MAP" ]; then
  [ "$(jq -r .repo "$MAP")" = "$REPO" ] || die "$MAP belongs to another repository"
fi

# Issue number for "#12", "12" or an ID; empty if unknown.
number_of() {
  local n
  case "$1" in
    '#'*) echo "${1#\#}"; return ;;
    *[!0-9]*) n="$(map_get "$MAP" "$1")"
       [ -n "$n" ] || n="$(map_get "$BOOTSTRAP_MAP" "$1")"
       echo "$n" ;;
    *) echo "$1" ;;
  esac
}

need_gh() {
  command -v gh >/dev/null || die "the GitHub CLI (gh) is not installed"
  gh auth status >/dev/null 2>&1 || die "not signed in; run 'gh auth login'"
}

# Read issue $1 into $TMP/s$1.json, .body, .blockers and .hash.
snapshot() {
  gh issue view "$1" -R "$REPO" --json number,title,body,state,labels,milestone,assignees \
    > "$TMP/s$1.json" </dev/null || die "cannot read issue #$1"
  jq -r '.body // ""' "$TMP/s$1.json" | tr -d '\r' > "$TMP/s$1.body"
  gh api "repos/$REPO/issues/$1/dependencies/blocked_by?per_page=100" --jq '.[].number' \
    </dev/null > "$TMP/s$1.blockers" || die "cannot read dependencies of #$1"
  {
    jq -r '.title, ([.labels[].name] | sort | join(",")), (.milestone.title // "")' "$TMP/s$1.json"
    cat "$TMP/s$1.body"
    sort -n "$TMP/s$1.blockers"
  } | git hash-object --stdin > "$TMP/s$1.hash"
}

is_open() { [ "$(jq -r .state "$TMP/s$1.json")" = "OPEN" ]; }

# Line number where the script-written footer starts, or nothing.
footer_line() {
  awk '$0 == "---" { at = NR; next }
       at && /^[[:space:]]*$/ { next }
       at && /^\*\*(ID|Blocked by|Depends on):\*\*/ { found = at }
       { at = 0 }
       END { if (found) print found }' "$1"
}

# ------------------------------------------------------------------ pull
if [ $MODE = pull ]; then
  need_gh
  n="$(number_of "$PULL")"
  printf '%s' "$n" | grep -qE '^[0-9]+$' || die "unknown issue '$PULL'"
  if grep -lE "^update: *#?$n[[:space:]]*\$" "$DIR"/*.md >/dev/null 2>&1; then
    die "an update for #$n is already in this folder"
  fi
  snapshot "$n"
  is_open "$n" || die "#$n is closed. Write a new issue spec instead."
  title="$(jq -r .title "$TMP/s$n.json")"
  id="$(printf '%s' "$title" | sed -nE 's/^([A-Z]+-[0-9]+): .*/\1/p')"
  [ -z "$id" ] || title="${title#"$id": }"
  end="$(footer_line "$TMP/s$n.body")"
  out="$DIR/update-$n${id:+-$id}.md"
  [ ! -e "$out" ] || die "$out already exists"
  {
    echo "---"
    echo "update: #$n"
    echo "base: $(cat "$TMP/s$n.hash")"
    echo "title: $title"
    echo "labels: $(jq -r '[.labels[].name | select(test("^phase-[0-9]+$") | not)] | join(", ")' "$TMP/s$n.json")"
    echo "phase: $(jq -r '[.labels[].name | select(test("^phase-[0-9]+$")) | ltrimstr("phase-")][0] // ""' "$TMP/s$n.json")"
    echo "depends-on: $(sed 's/^/#/' "$TMP/s$n.blockers" | paste -sd',' - | sed 's/,/, /g')"
    echo "---"
    echo
    if [ -n "$end" ]; then head -n $((end - 1)) "$TMP/s$n.body"; else cat "$TMP/s$n.body"; fi
  } > "$out"
  echo "Wrote $out"
  [ "$(jq '.assignees | length' "$TMP/s$n.json")" = 0 ] || echo "Warning: #$n is assigned; work may have started."
  exit 0
fi

# ----------------------------------------------------------------- parse
# Each spec gets a key: its ID (new issue) or U<number> (update).
NEW=""
UPDATES=""
for file in "$DIR"/*.md; do
  [ -f "$file" ] || continue
  name="$(basename "$file")"
  case "$name" in AGENTS.md|README.md) continue ;; esac

  tr -d '\r' < "$file" > "$TMP/src"
  [ "$(head -n 1 "$TMP/src")" = "---" ] || die "$name: must start with a --- front matter line"
  end="$(awk 'NR > 1 && $0 == "---" { print NR; exit }' "$TMP/src")"
  [ -n "$end" ] || die "$name: front matter is not closed with ---"
  sed -n "2,$((end - 1))p" "$TMP/src" > "$TMP/front"

  bad="$(grep -vE '^((id|update|base|title|labels|phase|depends-on):.*|[[:space:]]*)$' "$TMP/front" || true)"
  [ -z "$bad" ] || die "$name: unknown front matter line: $bad"
  dup="$(sed -n 's/^\([a-z-]*\):.*/\1/p' "$TMP/front" | sort | uniq -d)"
  [ -z "$dup" ] || die "$name: repeated key: $dup"
  field() { sed -n "s/^$1://p" "$TMP/front" | trim; }

  update="$(field update)"
  update="${update#\#}"
  if [ -n "$update" ]; then
    printf '%s' "$update" | grep -qE '^[0-9]+$' || die "$name: update must be an issue number"
    [ -n "$(field base)" ] || die "$name: base is missing; create updates with --pull"
    key="U$update"
    [ ! -e "$TMP/$key.file" ] || die "$name: #$update is also updated by $(cat "$TMP/$key.file")"
    field base > "$TMP/$key.base"
    UPDATES="$UPDATES $key"
  else
    key="$(field id)"
    printf '%s' "$key" | grep -qE '^[A-Z]+-[0-9]+$' || die "$name: id must look like UC-36, got '$key'"
    [ ! -e "$TMP/$key.file" ] || die "$name: id $key is also used by $(cat "$TMP/$key.file")"
    [ -z "$(map_get "$BOOTSTRAP_MAP" "$key")" ] || die "$name: $key already exists (see bootstrap/issue-map.json)"
    if grep -qsE "^id: *$key[[:space:]]*\$" "$ARCHIVE"/*.md; then
      die "$name: $key was already uploaded (see archive/). Use --pull to change an open issue."
    fi
    NEW="$NEW $key"
  fi

  title="$(field title)"
  [ -n "$title" ] || die "$name: title is missing"
  phase="$(field phase)"
  [ -z "$phase" ] || printf '%s' "$phase" | grep -qE '^[0-9]+$' || die "$name: phase must be a number"

  # Drop leading and trailing blank lines.
  sed -n "$((end + 1)),\$p" "$TMP/src" | sed '/./,$!d' \
    | awk '/[^[:space:]]/ { for (; b > 0; b--) print ""; print; next } { b++ }' > "$TMP/$key.body"
  grep -q '[^[:space:]]' "$TMP/$key.body" || die "$name: body is empty"

  echo "$name" > "$TMP/$key.file"
  echo "$title" > "$TMP/$key.title"
  echo "$phase" > "$TMP/$key.phase"
  { field labels | tr ',' '\n'; [ -z "$phase" ] || echo "phase-$phase"; } \
    | trim | sed '/^$/d' | sort -u > "$TMP/$key.labels"
  field depends-on | tr ',' '\n' | trim | sed '/^$/d; /^none$/d' | awk '!seen[$0]++' > "$TMP/$key.deps"
done
[ -n "$NEW$UPDATES" ] || { echo "No issue specs to upload in $DIR"; exit 0; }

# -------------------------------------------------------------- validate
for key in $NEW $UPDATES; do
  while IFS= read -r dep; do
    case "$dep" in
      '#'*) printf '%s' "$dep" | grep -qE '^#[0-9]+$' || die "$key: bad dependency '$dep'" ;;
      *)
        printf '%s' "$dep" | grep -qE '^[A-Z]+-[0-9]+$' || die "$key: bad dependency '$dep'"
        [ "$dep" != "$key" ] || die "$key depends on itself"
        [ -e "$TMP/$dep.file" ] || [ -n "$(number_of "$dep")" ] || die "$key depends on unknown id $dep" ;;
    esac
  done < "$TMP/$key.deps"
done

# Order new specs so every issue is created after the ones that block it.
ORDER=""
left="$NEW"
while [ -n "$left" ]; do
  next=""; moved=0
  for id in $left; do
    ready=1
    while IFS= read -r dep; do
      if [ -e "$TMP/$dep.file" ]; then
        case " $ORDER " in *" $dep "*) ;; *) ready=0 ;; esac
      fi
    done < "$TMP/$id.deps"
    if [ $ready = 1 ]; then ORDER="$ORDER $id"; moved=1; else next="$next $id"; fi
  done
  [ $moved = 1 ] || die "dependency cycle among:$next"
  left="$next"
done

if [ $MODE = dry ]; then
  echo "Plan for $REPO (nothing is sent):"
  for key in $ORDER $UPDATES; do
    case "$key" in U[0-9]*) action="update #${key#U}" ;; *) action="create $key" ;; esac
    deps="$(paste -sd' ' "$TMP/$key.deps")"
    echo "  $action: $(cat "$TMP/$key.title")"
    echo "      labels: $(paste -sd',' "$TMP/$key.labels")  blocked by: ${deps:-none}"
  done
  exit 0
fi

# ---------------------------------------------------------------- GitHub
need_gh
gh label list -R "$REPO" --limit 1000 --json name --jq '.[].name' > "$TMP/labels"
gh api "repos/$REPO/milestones?state=all&per_page=100" --paginate --jq '.[].title' > "$TMP/milestones"
gh issue list -R "$REPO" --state all --limit 5000 --json number,title \
  --jq '.[] | "\(.number)\t\(.title)"' > "$TMP/issues"

milestone_for() { awk -v p="Phase $1:" 'index($0, p) == 1 { print; exit }' "$TMP/milestones"; }

# Check everything before changing anything.
for key in $ORDER $UPDATES; do
  while IFS= read -r label; do
    grep -qixF -- "$label" "$TMP/labels" || die "$key: label '$label' does not exist in $REPO"
  done < "$TMP/$key.labels"
  phase="$(cat "$TMP/$key.phase")"
  [ -z "$phase" ] || [ -n "$(milestone_for "$phase")" ] || die "$key: no milestone for phase $phase"
done
for key in $UPDATES; do
  n="${key#U}"
  name="$(cat "$TMP/$key.file")"
  snapshot "$n"
  is_open "$n" || die "$name: #$n is closed. Write a new issue spec instead."
  [ "$(cat "$TMP/s$n.hash")" = "$(cat "$TMP/$key.base")" ] \
    || die "$name: #$n changed on GitHub since it was pulled. Move this file aside, pull again and reapply."
done

issue_id() { gh api "repos/$REPO/issues/$1" --jq .id </dev/null; }

add_blocker() { # issue number, blocker number
  local blocker_id attempt
  blocker_id="$(issue_id "$2")" || return 1
  for attempt in 1 2 3; do
    if printf '{"issue_id": %s}' "$blocker_id" | gh api -X POST \
        "repos/$REPO/issues/$1/dependencies/blocked_by" --input - >/dev/null; then
      return 0
    fi
    [ $attempt = 3 ] || sleep $((attempt * 30))
  done
  return 1
}

remove_blocker() {
  local blocker_id
  blocker_id="$(issue_id "$2")" || return 1
  gh api -X DELETE "repos/$REPO/issues/$1/dependencies/blocked_by/$blocker_id" </dev/null >/dev/null
}

# "#12 (UC-01), #14" for the dependencies of spec $1.
links_for() {
  local dep n link links=""
  while IFS= read -r dep; do
    n="$(number_of "$dep")"
    case "$dep" in '#'*) link="#$n" ;; *) link="#$n ($dep)" ;; esac
    links="${links:+$links, }$link"
  done < "$TMP/$1.deps"
  echo "${links:-none}"
}

# Add the blockers of spec $1 that issue $2 lacks. $3 lists those it has.
add_deps() {
  local dep blocker failed=0
  for dep in $(cat "$TMP/$1.deps"); do
    blocker="$(number_of "$dep")"
    if grep -qx "$blocker" "$3"; then continue; fi
    if add_blocker "$2" "$blocker"; then
      echo "  #$2 blocked by #$blocker"; sleep "$DELAY"
    else
      echo "FAILED: #$2 blocked by #$blocker" >&2; failed=1
    fi
  done
  return $failed
}

archive() { # spec key
  local name dest
  name="$(cat "$TMP/$1.file")"
  mkdir -p "$ARCHIVE"
  dest="$ARCHIVE/$name"
  [ ! -e "$dest" ] || dest="$ARCHIVE/${name%.md}-$(date +%Y%m%d%H%M%S).md"
  mv "$DIR/$name" "$dest"
  echo "  archived $name"
}

problems=0

for id in $ORDER; do
  title="$id: $(cat "$TMP/$id.title")"
  number="$(map_get "$MAP" "$id")"

  if [ -z "$number" ]; then
    # Recover from a lost map or an interrupted run.
    number="$(awk -F'\t' -v p="$id:" 'index($2, p) == 1 { print $1; exit }' "$TMP/issues")"
    if [ -n "$number" ]; then
      found="$(awk -F'\t' -v n="$number" '$1 == n { print $2 }' "$TMP/issues")"
      [ "$found" = "$title" ] || die "$id is already used by #$number '$found'"
      map_set "$id" "$number"
      echo "found    #$number $title"
    fi
  fi

  if [ -z "$number" ]; then
    phase="$(cat "$TMP/$id.phase")"
    {
      cat "$TMP/$id.body"
      printf '\n---\n**ID:** %s%s\n\n**Blocked by:** %s\n' \
        "$id" "${phase:+ | **Phase:** $phase}" "$(links_for "$id")"
    } > "$TMP/body"

    set -- issue create -R "$REPO" --title "$title" --body-file "$TMP/body"
    [ -z "$phase" ] || set -- "$@" --milestone "$(milestone_for "$phase")"
    while IFS= read -r label; do set -- "$@" --label "$label"; done < "$TMP/$id.labels"
    url="$(gh "$@" </dev/null)" || die "could not create $id; re-run to resume"
    number="$(printf '%s\n' "$url" | sed -n 's|.*/issues/\([0-9][0-9]*\).*|\1|p' | tail -n 1)"
    [ -n "$number" ] || die "$id: no issue number in gh output: $url"
    map_set "$id" "$number"
    echo "created  #$number $title"
    sleep "$DELAY"
  fi

  snapshot "$number"
  if ! is_open "$number"; then
    echo "  #$number is closed; left unchanged"
    archive "$id"
  elif add_deps "$id" "$number" "$TMP/s$number.blockers"; then
    archive "$id"
  else
    problems=1
  fi
done

for key in $UPDATES; do
  n="${key#U}"
  name="$(cat "$TMP/$key.file")"
  current="$(jq -r .title "$TMP/s$n.json")"
  id="$(printf '%s' "$current" | sed -nE 's/^([A-Z]+-[0-9]+): .*/\1/p')"
  title="${id:+$id: }$(cat "$TMP/$key.title")"
  phase="$(cat "$TMP/$key.phase")"

  # Keep the existing ID line of the footer; rebuild the dependency line.
  end="$(footer_line "$TMP/s$n.body")"
  idline=""
  [ -z "$end" ] || idline="$(tail -n +"$end" "$TMP/s$n.body" | grep -m1 '^\*\*ID:\*\*' || true)"
  [ -z "$phase" ] || idline="$(printf '%s' "$idline" | sed "s/\*\*Phase:\*\* [0-9]*/**Phase:** $phase/")"
  {
    cat "$TMP/$key.body"
    if [ -n "$idline" ] || [ -s "$TMP/$key.deps" ]; then
      printf '\n---\n'
      [ -z "$idline" ] || printf '%s\n\n' "$idline"
      printf '**Blocked by:** %s\n' "$(links_for "$key")"
    fi
  } > "$TMP/body"

  set -- issue edit "$n" -R "$REPO" --title "$title" --body-file "$TMP/body"
  [ -z "$phase" ] || set -- "$@" --milestone "$(milestone_for "$phase")"
  jq -r '.labels[].name' "$TMP/s$n.json" > "$TMP/have"
  while IFS= read -r label; do
    grep -qixF -- "$label" "$TMP/have" || set -- "$@" --add-label "$label"
  done < "$TMP/$key.labels"
  while IFS= read -r label; do
    case "$label" in phase-[0-9]*) [ -n "$phase" ] || continue ;; esac
    grep -qixF -- "$label" "$TMP/$key.labels" || set -- "$@" --remove-label "$label"
  done < "$TMP/have"
  gh "$@" </dev/null >/dev/null || die "$name: could not update #$n; pull again before retrying"
  echo "updated  #$n $title"
  sleep "$DELAY"

  ok=1
  add_deps "$key" "$n" "$TMP/s$n.blockers" || ok=0
  : > "$TMP/want"
  for dep in $(cat "$TMP/$key.deps"); do number_of "$dep" >> "$TMP/want"; done
  for blocker in $(cat "$TMP/s$n.blockers"); do
    if grep -qx "$blocker" "$TMP/want"; then continue; fi
    if remove_blocker "$n" "$blocker"; then
      echo "  #$n no longer blocked by #$blocker"; sleep "$DELAY"
    else
      echo "FAILED: unblock #$n from #$blocker" >&2; ok=0
    fi
  done

  if [ $ok = 1 ]; then
    archive "$key"
  else
    # Record the new state so that a re-run can finish the job.
    snapshot "$n"
    sed "s/^base:.*/base: $(cat "$TMP/s$n.hash")/" "$DIR/$name" > "$TMP/spec"
    cp "$TMP/spec" "$DIR/$name"
    problems=1
  fi
done

[ $problems = 0 ] && echo "Done." || echo "Finished with problems; files not archived can be re-run."
exit $problems