#!/bin/sh
resolve_node() {
  if command -v node >/dev/null 2>&1; then
    command -v node
    return 0
  fi
  nvm_dir="${NVM_DIR:-$HOME/.nvm}"
  if [ -r "$nvm_dir/alias/default" ]; then
    default_ver=$(tr -d '\r\n' < "$nvm_dir/alias/default")
    case "$default_ver" in
      v*)
        [ -x "$nvm_dir/versions/node/$default_ver/bin/node" ] && printf '%s\n' "$nvm_dir/versions/node/$default_ver/bin/node" && return 0
        ;;
    esac
  fi
  for candidate in "$HOME/.volta/bin/node" "$HOME/.fnm/current/bin/node" /usr/local/bin/node /opt/homebrew/bin/node; do
    [ -x "$candidate" ] && printf '%s\n' "$candidate" && return 0
  done
  return 1
}
NODE=$(resolve_node || true)
if [ -z "$NODE" ]; then
  echo "Git 훅 오류: node를 찾을 수 없습니다. PATH 또는 NVM_DIR 설정을 확인하세요." >&2
  exit 1
fi
