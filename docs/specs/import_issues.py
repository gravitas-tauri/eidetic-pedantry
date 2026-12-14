#!/usr/bin/env python3
"""Create GitHub issues from use-cases.md using the GitHub CLI (`gh`).

Pass 1: create labels and milestones, then one issue per UC-xx / FD-xx item,
        recording which GitHub issue number each ID received.
Pass 2: rewrite each issue body so its dependencies are real issue links
        ("Blocked by #12 (UC-21)"). This is text only; GitHub search cannot
        filter on it.
Pass 3: set GitHub's native "blocked by" relationships (the ones shown under
        "Relationships" in the issue sidebar and used by `-is:blocked`).
        Skips links that already exist, retries when GitHub rate-limits, and
        verifies the result, exiting non-zero if anything is missing.
Check:  read-only. Compare the native relationships on GitHub with the
        dependencies in the markdown and report any that are missing.

Usage:
    gh auth login                                  # once
    python3 import_issues.py --dry-run             # print what would happen
    python3 import_issues.py                       # passes 1, 2 and 3
    python3 import_issues.py --pass 1              # only create issues
    python3 import_issues.py --pass 2              # only rewrite body text
    python3 import_issues.py --pass 3              # only native relationships
    python3 import_issues.py --pass check          # verify, change nothing

The mapping (ID -> issue number) is saved to issue-map.json after every issue
is created, so a failed or interrupted run can be resumed by running the
script again: IDs already in the map are skipped.
"""

import argparse
import json
import re
import subprocess
import sys
import time
from pathlib import Path

DEFAULT_REPO = "gravitas-tauri/eidetic-pedantry"

AREA_BY_SECTION = {
    "A.": "capture",
    "B.": "organize",
    "C.": "expand",
    "D.": "study",
    "E.": "data",
}

LABEL_STYLE = {
    "usecase": ("1d76db", "Something a person does with the app"),
    "foundation": ("5319e7", "Technical work the use cases depend on"),
    "mvp": ("d93f0b", "Needed for the MVP"),
    "capture": ("0e8a16", "Use-case area: capture"),
    "organize": ("0e8a16", "Use-case area: organize"),
    "expand": ("0e8a16", "Use-case area: expand a note"),
    "study": ("0e8a16", "Use-case area: study"),
    "data": ("0e8a16", "Use-case area: progress and data"),
}
PHASE_COLOR = "fbca04"


# --------------------------------------------------------------------------
# Parsing
# --------------------------------------------------------------------------

def parse_markdown(text):
    """Return (items, phases) parsed from the tables in use-cases.md."""
    items = []
    phases = {}  # number -> (name, description)
    section = ""

    for line in text.splitlines():
        if line.startswith("## "):
            section = line[3:].strip()
            continue
        if not line.startswith("|"):
            continue

        cells = [c.strip() for c in line.strip().strip("|").split("|")]

        if re.fullmatch(r"(UC|FD)-\d+", cells[0]):
            if len(cells) != 6:
                sys.exit(f"Cannot parse row (expected 6 columns, got {len(cells)}): {line}")
            item_id, title, description, mvp, phase, deps = cells
            kind = "usecase" if item_id.startswith("UC") else "foundation"
            area = AREA_BY_SECTION.get(section[:2]) if kind == "usecase" else None
            dep_list = [] if deps.lower() == "none" else [d.strip() for d in deps.split(",")]
            items.append({
                "id": item_id,
                "title": title,
                "description": description,
                "mvp": mvp.lower() == "yes",
                "phase": int(phase),
                "deps": dep_list,
                "kind": kind,
                "area": area,
            })
        elif section == "Phases" and re.fullmatch(r"\d", cells[0]) and len(cells) == 3:
            phases[int(cells[0])] = (cells[1], cells[2])

    if not items:
        sys.exit("No UC-/FD- rows found. Is this the right file?")

    known = {i["id"] for i in items}
    seen = set()
    for item in items:
        if item["id"] in seen:
            sys.exit(f"Duplicate ID: {item['id']}")
        seen.add(item["id"])
        for dep in item["deps"]:
            if dep not in known:
                sys.exit(f"{item['id']} depends on unknown ID {dep}")
    for item in items:
        if item["phase"] not in phases:
            sys.exit(f"{item['id']} uses phase {item['phase']}, which is not in the Phases table")

    return items, phases


def milestone_title(phase, phases):
    return f"Phase {phase}: {phases[phase][0]}"


def labels_for(item):
    labels = [item["kind"], f"phase-{item['phase']}"]
    if item["mvp"]:
        labels.append("mvp")
    if item["area"]:
        labels.append(item["area"])
    return labels


def build_body(item, mapping=None):
    """Issue body. With a mapping, dependencies become issue links."""
    lines = [
        item["description"],
        "",
        "---",
        f"**ID:** {item['id']} | **Phase:** {item['phase']} | **MVP:** {'Yes' if item['mvp'] else 'No'}",
        "",
    ]
    if not item["deps"]:
        lines.append("**Blocked by:** none")
    elif mapping is None:
        lines.append(f"**Depends on:** {', '.join(item['deps'])} (links are added once all issues exist)")
    else:
        links = ", ".join(f"#{mapping[d]} ({d})" for d in item["deps"])
        lines.append(f"**Blocked by:** {links}")
    return "\n".join(lines) + "\n"


# --------------------------------------------------------------------------
# gh helpers
# --------------------------------------------------------------------------

class Gh:
    def __init__(self, repo, dry_run):
        self.repo = repo
        self.dry_run = dry_run
        self._fake_number = 0

    def run(self, args, stdin=None, read_only=False):
        cmd = ["gh"] + args
        if self.dry_run and not read_only:
            print("  [dry-run] " + " ".join(shell_quote(a) for a in cmd))
            return ""
        result = subprocess.run(cmd, input=stdin, capture_output=True, text=True)
        if result.returncode != 0:
            raise RuntimeError(f"gh failed: {' '.join(cmd)}\n{result.stderr.strip()}")
        return result.stdout.strip()

    def check_ready(self):
        if self.dry_run:
            return
        try:
            subprocess.run(["gh", "--version"], capture_output=True, check=True)
        except (FileNotFoundError, subprocess.CalledProcessError):
            sys.exit("The GitHub CLI (`gh`) is not installed or not on PATH.")
        status = subprocess.run(["gh", "auth", "status"], capture_output=True, text=True)
        if status.returncode != 0:
            sys.exit("Not signed in to GitHub. Run `gh auth login` first.")

    def ensure_label(self, name, color, description):
        self.run(["label", "create", name, "--color", color,
                  "--description", description, "--force", "-R", self.repo])

    def existing_milestones(self):
        if self.dry_run:
            return set()
        out = self.run(["api", f"repos/{self.repo}/milestones?state=all&per_page=100",
                        "--paginate", "--jq", ".[].title"], read_only=True)
        return set(out.splitlines())

    def create_milestone(self, title, description):
        self.run(["api", "-X", "POST", f"repos/{self.repo}/milestones",
                  "-f", f"title={title}", "-f", f"description={description}"])

    def create_issue(self, title, body, labels, milestone):
        args = ["issue", "create", "-R", self.repo, "--title", title,
                "--body-file", "-", "--milestone", milestone]
        for label in labels:
            args += ["--label", label]
        out = self.run(args, stdin=body)
        if self.dry_run:
            self._fake_number += 1
            return self._fake_number
        match = re.search(r"/issues/(\d+)", out)
        if not match:
            raise RuntimeError(f"Could not read the issue number from gh output: {out!r}")
        return int(match.group(1))

    def edit_issue_body(self, number, body):
        self.run(["issue", "edit", str(number), "-R", self.repo, "--body-file", "-"], stdin=body)

    def issue_id(self, number):
        """The numeric id (not the #number) the dependencies API needs."""
        return int(self.run(["api", f"repos/{self.repo}/issues/{number}", "--jq", ".id"],
                            read_only=True))

    def list_blockers(self, number):
        """Issue numbers that currently block this issue (native relationship)."""
        out = self.run(["api", f"repos/{self.repo}/issues/{number}/dependencies/blocked_by?per_page=100",
                        "--jq", ".[].number"], read_only=True)
        return {int(line) for line in out.splitlines() if line.strip()}

    def add_blocker(self, number, blocker_id):
        self.run(["api", "-X", "POST",
                  f"repos/{self.repo}/issues/{number}/dependencies/blocked_by",
                  "--input", "-"], stdin=json.dumps({"issue_id": blocker_id}))


def shell_quote(arg):
    return arg if re.fullmatch(r"[\w./:=@#-]+", arg) else "'" + arg.replace("'", "'\\''") + "'"


# --------------------------------------------------------------------------
# Mapping file
# --------------------------------------------------------------------------

def load_map(path, repo):
    if not path.exists():
        return {}
    data = json.loads(path.read_text())
    if data.get("repo") != repo:
        sys.exit(f"{path} was created for {data.get('repo')}, not {repo}. "
                 "Use a different --map file or remove it.")
    return {k: int(v) for k, v in data["issues"].items()}


def save_map(path, repo, mapping):
    path.write_text(json.dumps({"repo": repo, "issues": mapping}, indent=2, sort_keys=True) + "\n")


# --------------------------------------------------------------------------
# Passes
# --------------------------------------------------------------------------

def pass_one(gh, items, phases, mapping, map_path, delay):
    print("Pass 1: labels, milestones and issues")

    wanted = {}
    for item in items:
        for label in labels_for(item):
            if label.startswith("phase-"):
                number = int(label.split("-")[1])
                wanted[label] = (PHASE_COLOR, milestone_title(number, phases))
            else:
                wanted[label] = LABEL_STYLE[label]
    print(f"- Labels ({len(wanted)})")
    for name, (color, description) in sorted(wanted.items()):
        gh.ensure_label(name, color, description)

    used_phases = sorted({i["phase"] for i in items})
    existing = gh.existing_milestones()
    print(f"- Milestones ({len(used_phases)})")
    for phase in used_phases:
        title = milestone_title(phase, phases)
        if title in existing:
            print(f"  exists: {title}")
        else:
            gh.create_milestone(title, phases[phase][1])

    print(f"- Issues ({len(items)})")
    created = 0
    for item in items:
        if item["id"] in mapping:
            print(f"  skip {item['id']} (already #{mapping[item['id']]})")
            continue
        title = f"{item['id']}: {item['title']}"
        number = gh.create_issue(title, build_body(item),
                                 labels_for(item), milestone_title(item["phase"], phases))
        mapping[item["id"]] = number
        created += 1
        print(f"  {item['id']} -> #{number}")
        if not gh.dry_run:
            save_map(map_path, gh.repo, mapping)
            time.sleep(delay)  # stay clear of GitHub's secondary rate limits
    print(f"Created {created} issue(s). Mapping saved to {map_path}." if not gh.dry_run
          else f"Dry run: would create {created} issue(s).")


def require_all_mapped(items, mapping):
    missing = [i["id"] for i in items if i["id"] not in mapping]
    if missing:
        sys.exit("These IDs have no issue number yet; run pass 1 first: " + ", ".join(missing))


def pass_two(gh, items, mapping):
    print("Pass 2: dependency links in issue bodies")
    require_all_mapped(items, mapping)

    updated = 0
    for item in items:
        if not item["deps"]:
            continue
        number = mapping[item["id"]]
        gh.edit_issue_body(number, build_body(item, mapping))
        updated += 1
        print(f"  {item['id']} (#{number}) blocked by "
              + ", ".join(f"#{mapping[d]}" for d in item["deps"]))
    print(f"Updated {updated} issue(s).")


RATE_LIMIT_HINTS = ("rate limit", "spam", "abuse")


def add_with_retry(gh, number, blocker_id, retries, wait):
    for attempt in range(1, retries + 2):
        try:
            gh.add_blocker(number, blocker_id)
            return None
        except RuntimeError as err:
            message = " ".join(str(err).split("\n")[1:]) or str(err)
            limited = any(h in message.lower() for h in RATE_LIMIT_HINTS)
            if limited and attempt <= retries:
                print(f"    rate limited; waiting {wait * attempt:.0f}s (attempt {attempt}/{retries})")
                time.sleep(wait * attempt)
                continue
            return message
    return "gave up"


def find_missing(gh, items, mapping):
    """Compare GitHub's native relationships to the markdown. Returns (id, dep) pairs."""
    missing = []
    for item in items:
        if not item["deps"]:
            continue
        actual = gh.list_blockers(mapping[item["id"]])
        for dep in item["deps"]:
            if mapping[dep] not in actual:
                missing.append((item["id"], dep))
    return missing


def pass_three(gh, items, mapping, delay, retries, retry_wait):
    print("Pass 3: native 'blocked by' relationships")
    require_all_mapped(items, mapping)

    ids = {}
    added = existing = 0
    failures = []

    for item in items:
        if not item["deps"]:
            continue
        number = mapping[item["id"]]
        have = set() if gh.dry_run else gh.list_blockers(number)
        for dep in item["deps"]:
            blocker = mapping[dep]
            label = f"{item['id']} (#{number}) blocked by {dep} (#{blocker})"
            if blocker in have:
                existing += 1
                print(f"  already set: {label}")
                continue
            if blocker not in ids:
                ids[blocker] = "<id>" if gh.dry_run else gh.issue_id(blocker)
            error = add_with_retry(gh, number, ids[blocker], retries, retry_wait)
            if error:
                failures.append((label, error))
                print(f"  FAILED: {label}\n          {error}")
            else:
                added += 1
                print(f"  set: {label}")
                if not gh.dry_run:
                    time.sleep(delay)

    print(f"Relationships: {added} set, {existing} already present, {len(failures)} failed.")
    if gh.dry_run:
        return 0

    print("Verifying against GitHub...")
    missing = find_missing(gh, items, mapping)
    if missing:
        print("Still missing: " + ", ".join(f"{a} <- {b}" for a, b in missing))
    else:
        print("All relationships are in place.")
    return 1 if failures or missing else 0


def pass_check(gh, items, mapping):
    print("Check: native relationships vs the markdown")
    require_all_mapped(items, mapping)
    missing = find_missing(gh, items, mapping)
    total = sum(len(i["deps"]) for i in items)
    if missing:
        print(f"{len(missing)} of {total} relationships are missing:")
        for item_id, dep in missing:
            print(f"  {item_id} (#{mapping[item_id]}) should be blocked by {dep} (#{mapping[dep]})")
        return 1
    print(f"All {total} relationships are in place.")
    return 0


def main():
    parser = argparse.ArgumentParser(description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("file", nargs="?", default="use-cases.md", help="markdown file (default: use-cases.md)")
    parser.add_argument("--repo", default=DEFAULT_REPO, help=f"OWNER/REPO (default: {DEFAULT_REPO})")
    parser.add_argument("--pass", dest="which", choices=["1", "2", "3", "check", "all"], default="all")
    parser.add_argument("--map", default="issue-map.json", help="where to store the ID -> issue number map")
    parser.add_argument("--delay", type=float, default=1.0,
                        help="seconds to wait between writes (issues and relationships)")
    parser.add_argument("--retries", type=int, default=3, help="retries when GitHub rate-limits a relationship write")
    parser.add_argument("--retry-wait", type=float, default=30.0, help="base seconds to wait before a retry")
    parser.add_argument("--dry-run", action="store_true", help="print the gh commands without running them")
    args = parser.parse_args()

    items, phases = parse_markdown(Path(args.file).read_text(encoding="utf-8"))
    print(f"Parsed {len(items)} items "
          f"({sum(i['kind'] == 'usecase' for i in items)} use cases, "
          f"{sum(i['kind'] == 'foundation' for i in items)} foundations) for {args.repo}"
          + (" [dry run]" if args.dry_run else ""))

    gh = Gh(args.repo, args.dry_run)
    gh.check_ready()

    map_path = Path(args.map)
    mapping = load_map(map_path, args.repo)

    status = 0
    if args.which in ("1", "all"):
        pass_one(gh, items, phases, mapping, map_path, args.delay)
    if args.which in ("2", "all"):
        pass_two(gh, items, mapping)
    if args.which in ("3", "all"):
        status = pass_three(gh, items, mapping, args.delay, args.retries, args.retry_wait)
    if args.which == "check":
        status = pass_check(gh, items, mapping)
    sys.exit(status)


if __name__ == "__main__":
    main()
