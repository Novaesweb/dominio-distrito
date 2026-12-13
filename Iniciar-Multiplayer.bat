@echo off
title Dominio dos Distritos - Servidor Multiplayer Online
cd /d "%~dp0"
echo ====================================================
echo  Dominio dos Distritos - Servidor Multiplayer
echo ====================================================
echo Iniciando servidor WebSocket na porta 8787...
echo.
node server/multiplayer-server.mjs
pause
