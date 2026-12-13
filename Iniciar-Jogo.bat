@echo off
title Dominio dos Distritos - Servidor do Jogo
cd /d "%~dp0"

if not exist "node_modules" (
  echo Instalando dependencias pela primeira vez...
  call npm.cmd install
)

echo Iniciando o jogo desta pasta...
call npm.cmd run dev -- --host localhost --port 5193 --strictPort --open
pause
