# crisdll

Bot do Discord em **Node.js** (`discord.js` v14) para baixar vídeos e áudios de redes sociais — **TikTok, Twitter/X, Instagram, YouTube, Reddit, Facebook, Threads, Pinterest, Twitch, Kwai, Bluesky, Vimeo, SoundCloud** e outros sites suportados pelo `yt-dlp`.

Envie um link no chat e o bot responde com menus interativos para escolher **qualidade** e **formato** antes de baixar e enviar o arquivo como resposta.

---

## ✨ Funcionalidades

- **Detecção automática de links** no chat (inclui espelhos como `vxtwitter.com`, `fxtwitter.com`, `fixupx.com`, `ddinstagram.com` e `rxddit.com`).
- **Escolha interativa de qualidade e formato** via select menus e botões (`Baixar` / `Cancelar`):
  - **Qualidades:** `Melhor disponível`, `1080p`, `720p`, `480p`, `360p`, `Somente áudio`
  - **Formatos:** `MP4`, `MKV`, `WEBM`, `MP3`, `M4A`
- **Comando slash `/baixar`** para baixar direto informando `url`, `qualidade` e `formato`.
- **Comando slash `/ajuda`** com resumo de plataformas e uso.
- **Compatibilidade com o Discord:** prioriza `H.264 + AAC` em `.mp4` para reprodução inline.
- **Compressão automática com `ffmpeg`:** detecta o limite de upload do servidor (10 MB / 50 MB / 100 MB conforme nível de Boost) e tenta comprimir automaticamente se o arquivo passar do limite.
- **Segurança e limpeza:** usa `execFile` (sem shell), valida URLs `http/https`, aplica cooldown por usuário e remove arquivos temporários automaticamente após cada envio.

---

## 📁 Estrutura do Projeto

```text
crisdll/
├── src/
│   ├── config.js          # Qualidades, formatos, limites do Discord e env
│   ├── deploy-commands.js # Registro dos slash commands (/baixar, /ajuda)
│   ├── downloader.js      # Wrapper seguro do yt-dlp + compressão ffmpeg
│   ├── index.js           # Ponto de entrada do bot (eventos e interações)
│   ├── ui.js              # Embeds, select menus e botões
│   └── urlDetector.js     # Detecção, validação e normalização de URLs
├── .env.example           # Modelo de configuração (sem segredos)
├── .gitignore             # Bloqueia .env, cookies.txt, node_modules e temp
├── package.json
└── README.md
```

---

## ⚙️ Requisitos

- **Node.js** 18+
- **yt-dlp** no `PATH` (ou configurado via `YTDLP_PATH` no `.env`)
- **ffmpeg** no `PATH` (ou configurado via `FFMPEG_PATH` no `.env`)

### Como instalar `yt-dlp` e `ffmpeg`
- **Windows (winget):**
  ```powershell
  winget install yt-dlp.yt-dlp
  winget install Gyan.FFmpeg
  ```
- **Linux (Ubuntu/Debian):**
  ```bash
  sudo apt update && sudo apt install ffmpeg python3-pip
  pip3 install -U yt-dlp
  ```

---

## 🚀 Instalação e Uso

1. **Clone o repositório:**
   ```bash
   git clone https://github.com/cthelegend/crisdll.git
   cd crisdll
   ```

2. **Instale as dependências:**
   ```bash
   npm install
   ```

3. **Crie o bot no [Discord Developer Portal](https://discord.com/developers/applications):**
   - Na aba **Bot**, copie o **Token** e ative **MESSAGE CONTENT INTENT**.
   - Na aba **General Information**, copie o **Application ID (Client ID)**.
   - Em **OAuth2 → URL Generator**, marque `bot` e `applications.commands` com permissões:
     - *Send Messages*
     - *Attach Files*
     - *Embed Links*
     - *Read Message History*

4. **Configure o arquivo `.env`:**
   Copie `.env.example` para `.env` e preencha seus dados:
   ```env
   DISCORD_TOKEN=seu_token_aqui
   CLIENT_ID=seu_client_id_aqui
   GUILD_ID=id_do_seu_servidor_opcional
   ```

5. **Registre os slash commands (opcional, para `/baixar` e `/ajuda`):**
   ```bash
   npm run deploy
   ```

6. **Inicie o bot:**
   ```bash
   npm start
   ```

> **Windows PowerShell:** se `npm.ps1` estiver bloqueado pela política de execução, use `npm.cmd` (ex.: `npm.cmd install`, `npm.cmd run deploy`, `npm.cmd start`).

---

## 🔒 Segurança

- **Nunca** envie `.env`, tokens do Discord ou `cookies.txt` para o repositório. Todos eles já estão listados no `.gitignore`.
- Se algum link do Instagram ou Twitter/X exigir login, exporte os cookies no formato Netscape para `cookies.txt` localmente e aponte `COOKIES_FILE=./cookies.txt` no `.env`.

---

## 🔧 Manutenção

Redes sociais atualizam suas APIs com frequência. Mantenha o `yt-dlp` sempre atualizado:
```bash
yt-dlp -U
```
*(No Windows via winget: `winget upgrade yt-dlp.yt-dlp`)*
