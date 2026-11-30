#!/bin/bash
# SessionStart: lấy code mới từ origin. Chỉ pull khi working tree sạch và fast-forward được.
# Không bao giờ merge, rebase hay ghi đè thay đổi đang làm dở.
# Cài gói khi chưa có node_modules (máy vừa clone) hoặc khi package-lock.json đổi sau lúc pull.
set -u
cd "${CLAUDE_PROJECT_DIR:-$(dirname "$0")/../..}" || exit 0
[ "${CLAUDE_CODE_REMOTE:-}" = "true" ] && exit 0   # phiên cloud tự clone mới

notes=()
note() { notes+=("$1"); }
finish() { # in JSON cho Claude Code: systemMessage hiện cho người dùng, additionalContext cho Claude
  [ ${#notes[@]} -eq 0 ] && exit 0
  node -e 'const m=process.argv.slice(1).join(" ");console.log(JSON.stringify({systemMessage:m,hookSpecificOutput:{hookEventName:"SessionStart",additionalContext:m}}))' "${notes[@]}"
  exit 0
}
install_deps() { # $1: lý do
  if npm install --no-audit --no-fund --loglevel=error >/dev/null 2>&1; then
    note "$1, đã chạy npm install."
  else
    note "$1 nhưng npm install lỗi, chạy lại bằng tay."
  fi
}

export GIT_TERMINAL_PROMPT=0 GIT_SSH_COMMAND="ssh -o BatchMode=yes -o ConnectTimeout=10"
if ! git fetch --quiet --prune origin 2>/dev/null; then
  note "Đồng bộ: không fetch được origin (mất mạng hoặc chưa có SSH key). Chưa pull."
  [ -d node_modules ] || install_deps "Chưa có node_modules"
  finish
fi

pulled=0
if ! branch=$(git symbolic-ref --quiet --short HEAD); then
  note "Đồng bộ: đang ở detached HEAD, không pull."
elif upstream=$(git rev-parse --abbrev-ref --symbolic-full-name '@{u}' 2>/dev/null); then
  behind=$(git rev-list --count "HEAD..$upstream")
  ahead=$(git rev-list --count "$upstream..HEAD")
  if [ "$behind" -eq 0 ]; then
    :
  elif [ -n "$(git status --porcelain)" ]; then
    note "Đồng bộ: $upstream có $behind commit mới, nhưng $branch còn thay đổi chưa commit nên chưa pull. Commit hoặc stash rồi chạy: git pull --ff-only"
  elif [ "$ahead" -gt 0 ]; then
    note "Đồng bộ: $branch và $upstream đã rẽ nhánh ($ahead commit chỉ có ở máy này, $behind chỉ có trên origin). Không tự pull; cần git pull --rebase hoặc merge."
  else
    old=$(git rev-parse HEAD)
    if git merge --ff-only --quiet "$upstream" 2>/dev/null; then
      pulled=1
      note "Đồng bộ: đã pull $behind commit mới từ $upstream: $(git log --format='%s' "$old..HEAD" | head -5 | paste -sd ';' -)."
    else
      note "Đồng bộ: pull fast-forward thất bại, kiểm tra bằng git status."
    fi
  fi
fi

if [ ! -d node_modules ]; then
  install_deps "Chưa có node_modules"
elif [ "$pulled" -eq 1 ] && ! git diff --quiet "$old" HEAD -- package-lock.json; then
  install_deps "package-lock.json đổi"
fi
finish
