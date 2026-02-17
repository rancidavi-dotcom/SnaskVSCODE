# Snask (VS Code)

Extensão “de verdade” para Snask:
- Syntax highlighting (`.snask`)
- Snippets
- Ícone de arquivo `.snask` (tema “Snask (Snake S)”)
- Comandos: build / run / setup
- Diagnósticos no editor (Problems) ao salvar

## Instalar (modo dev)

1. Abra a pasta `vscode-snask/` no VS Code
2. Rode no terminal:
   - `npm i`
   - `npm run build`
3. `Run and Debug` → `Run Extension`

## Usar

- `Snask: Build current file`
- `Snask: Run current file`
- `Snask: Setup (rebuild runtime)`

## Ícones

Para usar o ícone “S cobra” nos arquivos:
- `Preferences: File Icon Theme` → selecione `Snask (Snake S)`

## Config

- `snask.path` (default: `snask`)
- `snask.autoBuildOnSave` (default: `true`)

