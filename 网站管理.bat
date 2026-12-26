@echo off
chcp 936 >nul
setlocal
cd /d "%~dp0"
set "PATH=%PATH%;%ProgramFiles%\nodejs;%ProgramFiles(x86)%\nodejs;%LOCALAPPDATA%\Programs\nodejs"
where node >nul 2>nul
if errorlevel 1 goto NONODE
goto MENU

:NONODE
echo.
echo [提示] 没有找到 Node.js。
echo 请打开 https://nodejs.org/zh-cn 下载 LTS 长期支持版，一路点下一步安装。
echo 安装完成后重新双击本文件即可。
echo.
pause
exit /b 1

:MENU
echo.
echo ==================================================
echo   沈嘉辰的猫咪日记 - 网站管理
echo     1. 打开网页编辑器（改文字 / 传图，默认）
echo     2. 只导出 zip 压缩包（上传平台直接传 zip）
echo     3. 只导出上传文件夹（纯网页目录，直接传文件）
echo     4. 两个都要（zip 压缩包 + 上传文件夹）
echo     0. 退出
echo ==================================================
set "M="
set /p "M=直接按回车打开编辑器，或输入 1 / 2 / 3 / 4 / 0 后回车："
if "%M%"=="" goto RUN_EDIT
if "%M%"=="1" goto RUN_EDIT
if "%M%"=="2" goto RUN_ZIP
if "%M%"=="3" goto RUN_DIR
if "%M%"=="4" goto RUN_BOTH
if "%M%"=="0" exit /b 0
echo 输入无效，请重新输入。
goto MENU

:RUN_EDIT
node tools\editor-server.mjs
echo.
echo 编辑器窗口已关闭或已在后台运行。按回车返回菜单，或直接关闭本窗口。
pause >nul
goto MENU

:RUN_ZIP
node tools\package.mjs --mode zip
if not "%OPEN_BROWSER%"=="0" if exist "%~dp0..\AboutZane-CatDiary-Deploy.zip" explorer /select,"%~dp0..\AboutZane-CatDiary-Deploy.zip"
echo.
pause
goto MENU

:RUN_DIR
node tools\package.mjs --mode dir
if not "%OPEN_BROWSER%"=="0" if exist "%~dp0..\AboutZane-CatDiary-Upload" explorer "%~dp0..\AboutZane-CatDiary-Upload"
echo.
pause
goto MENU

:RUN_BOTH
node tools\package.mjs --mode both
if not "%OPEN_BROWSER%"=="0" if exist "%~dp0..\AboutZane-CatDiary-Deploy.zip" explorer /select,"%~dp0..\AboutZane-CatDiary-Deploy.zip"
echo.
echo zip 压缩包和上传文件夹 AboutZane-CatDiary-Upload 都在同一个文件夹里。
echo.
pause
goto MENU
