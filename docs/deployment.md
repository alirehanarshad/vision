# Deployment & Windows Packaging

## Production Build

```powershell
npm run build
```

Outputs:
- `dist/renderer/` — Vite production bundle
- `dist/main/` — Compiled Electron main process
- `dist/preload/` — Compiled preload bridge

## Windows Packaging (NSIS Installer + Portable)

```powershell
npm run package:win
```

`electron-builder.yml` unpacks `node_modules/sql.js/dist/sql-wasm.wasm` cleanly alongside the ASAR archive so SQLite runs reliably with zero native ABI build requirements on Windows x64. Installers and portable executables are emitted to `release/`.
