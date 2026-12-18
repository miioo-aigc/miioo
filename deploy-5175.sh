#!/usr/bin/env bash
set -euo pipefail

case "${1:-}" in
  ''|--check) ;;
  *) echo '用法：bash deploy-5175.sh [--check]' >&2; exit 2 ;;
esac
[[ $# -le 1 ]] || exit 2
cd "$(dirname "$0")/frontend"
work=$(mktemp -d /tmp/miioo25.XXXXXXXX)
trap 'rm -rf -- "$work"' EXIT
echo '正在构建本地最新前端…'
VITE_API_BASE_URL='' ./node_modules/.bin/vite build --outDir "$work/dist" --logLevel error
cd "$work/dist"
test -s index.html && test -d assets || { echo '构建产物不完整'; exit 1; }
test -z "$(find . -type l -print -quit)" || { echo '构建目录包含符号链接，停止发布'; exit 1; }
COPYFILE_DISABLE=1 tar -czf "$work/site.tgz" .
digest=$(shasum -a 256 "$work/site.tgz" | cut -d ' ' -f1)
[[ $digest =~ ^[a-f0-9]{64}$ ]]

remote=$(cat <<'REMOTE'
set -euo pipefail
stage=$HOME/$release
[[ $release =~ ^miioo25\.[a-zA-Z0-9]{8}$ && -d $stage && ! -L $stage ]]
trap 'rm -rf -- "$stage"' EXIT
cd "$stage"
printf '%s  site.tgz\n' "$digest" | sha256sum -c -
mkdir src
tar -xzf site.tgz -C src
src=$stage/src
cd /data/apps/miioo-v2.5
[[ $(pwd -P) == /data/apps/miioo-v2.5 && -s dist/index.html && ! -L dist ]]
exec 9<.
flock -n 9 || { echo '已有发布正在进行'; exit 1; }
test -z "$(find dist -type l -print -quit)"
url=https://10.20.100.93:5175/
verify() {
  curl --noproxy '*' -kfSs --max-time 15 "$url" | cmp - "$1/index.html"
}
verify dist || { echo '当前首页与部署目录不匹配，已停止'; exit 1; }
sudo -v
next=$(sudo mktemp -d "$PWD/release.XXXXXXXX")
sudo chmod 755 "$next"
# 保留旧资源；硬链接节省备份空间，更新文件时必须替换而非原地写入。
sudo cp -al dist/. "$next/"
sudo rsync -rc --no-inplace --chmod=D755,F644 --perms "$src/" "$next/"
sudo diff -qr "$src" "$next" | grep -vF "Only in $next" || true
sudo diff -q "$src/index.html" "$next/index.html"
swap() {
  sudo python3 - "$next" <<'PY'
import ctypes, os, sys
lib = ctypes.CDLL(None, use_errno=True)
if lib.renameat2(-100, b'dist', -100, os.fsencode(sys.argv[1]), 2):
    error = ctypes.get_errno()
    raise OSError(error, os.strerror(error))
PY
}
swap
if ! verify "$src"; then
  swap
  echo '新版首页验证失败，已切回原目录' >&2
  exit 1
fi
echo "服务器验证通过，上一版保留在 $next"
REMOTE
)
bash -n <<< "$remote"
if [[ ${1:-} == --check ]]; then
  echo '本地构建、打包和脚本语法检查通过，未连接服务器。'
  exit 0
fi
host=a@10.20.100.93
opts=(-o StrictHostKeyChecking=yes -o HostKeyAlgorithms=ssh-ed25519 -o UpdateHostKeys=no
      -o PreferredAuthentications=password -o PubkeyAuthentication=no -o ConnectTimeout=10)
echo '正在上传，请按终端提示输入登录和管理密码。'
release=$(ssh -T "${opts[@]}" "$host" 'set -e
d=$(mktemp -d "$HOME/miioo25.XXXXXXXX")
cat > "$d/site.tgz"
basename "$d"' < "$work/site.tgz")
[[ $release =~ ^miioo25\.[a-zA-Z0-9]{8}$ ]]
ssh -t "${opts[@]}" "$host" "export release=$release digest=$digest; bash -c $(printf '%q' "$remote")"
url=https://10.20.100.93:5175/
curl --noproxy '*' -kfSs --max-time 15 "$url" | cmp - index.html || {
  echo '服务器已发布，但本机未能核对首页，请检查网络。' >&2
  exit 1
}
echo "发布完成，已核对新版首页：$url"
