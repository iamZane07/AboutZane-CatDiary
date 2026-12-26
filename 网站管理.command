#!/bin/bash
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null 2>&1; then
  for p in /opt/homebrew/bin/node /usr/local/bin/node "$HOME/.volta/bin/node"; do
    if [ -x "$p" ]; then export PATH="$(dirname "$p"):$PATH"; break; fi
  done
fi
if ! command -v node >/dev/null 2>&1; then
  echo "没有找到 Node.js。"
  echo "请前往 https://nodejs.org/zh-cn 下载 LTS 长期支持版，安装后重新双击本文件。"
  read -r -p "按回车关闭窗口..."
  exit 1
fi

reveal_export() {
  [ "${OPEN_BROWSER:-1}" = "0" ] && return 0
  case "$1" in
    zip) [ -f "$(cd .. && pwd)/AboutZane-CatDiary-Deploy.zip" ] && open -R "$(cd .. && pwd)/AboutZane-CatDiary-Deploy.zip" ;;
    dir) [ -d "$(cd .. && pwd)/AboutZane-CatDiary-Upload" ] && open "$(cd .. && pwd)/AboutZane-CatDiary-Upload" ;;
    both) [ -f "$(cd .. && pwd)/AboutZane-CatDiary-Deploy.zip" ] && open -R "$(cd .. && pwd)/AboutZane-CatDiary-Deploy.zip" ;;
  esac
}

while true; do
  echo ""
  echo "=================================================="
  echo "  沈嘉辰的猫咪日记 · 网站管理"
  echo "    1. 打开网页编辑器（改文字 / 传图，默认）"
  echo "    2. 只导出 zip 压缩包（上传平台直接传 zip）"
  echo "    3. 只导出上传文件夹（纯网页目录，直接传文件）"
  echo "    4. 两个都要（zip 压缩包 + 上传文件夹）"
  echo "    0. 退出"
  echo "=================================================="
  read -r -p "直接按回车打开编辑器，或输入 1 / 2 / 3 / 4 / 0 后回车：" M
  case "$M" in
    ""|1)
      node tools/editor-server.mjs
      echo ""
      read -r -p "编辑器窗口已结束（或已在后台运行）。按回车返回菜单..." _
      ;;
    2|3|4)
      MODE="zip"
      [ "$M" = "3" ] && MODE="dir"
      [ "$M" = "4" ] && MODE="both"
      node tools/package.mjs --mode "$MODE"
      reveal_export "$MODE"
      echo ""
      read -r -p "完成！按回车返回菜单..." _
      ;;
    0)
      exit 0
      ;;
    *)
      echo "输入无效，请重新输入。"
      ;;
  esac
done
