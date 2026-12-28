const {
  ActionRowBuilder,
  StringSelectMenuBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
} = require('discord.js');
const { QUALITIES, FORMATS, QUALITY_MAP, FORMAT_MAP } = require('./config');
const { SUPPORTED_PLATFORMS } = require('./urlDetector');

function buildSelectionEmbed({ platform, quality, format, maxLimitText }) {
  const qualLabel = QUALITY_MAP.get(quality)?.label || quality;
  const fmtLabel = FORMAT_MAP.get(format)?.label || format.toUpperCase();

  return new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle(`📥 Link detectado — ${platform}`)
    .setDescription('Escolha a **qualidade** e o **formato** desejados e clique em **Baixar**.')
    .addFields(
      { name: 'Qualidade selecionada', value: qualLabel, inline: true },
      { name: 'Formato selecionado', value: fmtLabel, inline: true },
      { name: 'Limite do servidor', value: maxLimitText, inline: true }
    )
    .setFooter({ text: 'Expira em 2 minutos • Somente quem enviou o link pode interagir' });
}

function buildSelectionComponents({ quality, format, disabled = false }) {
  const qualityMenu = new StringSelectMenuBuilder()
    .setCustomId('select_quality')
    .setPlaceholder('Escolha a qualidade')
    .setDisabled(disabled)
    .addOptions(
      QUALITIES.map((q) => ({
        label: q.label,
        description: q.description,
        value: q.id,
        emoji: q.emoji,
        default: q.id === quality,
      }))
    );

  const formatMenu = new StringSelectMenuBuilder()
    .setCustomId('select_format')
    .setPlaceholder('Escolha o formato')
    .setDisabled(disabled)
    .addOptions(
      FORMATS.map((f) => ({
        label: f.label,
        description: f.description,
        value: f.id,
        emoji: f.emoji,
        default: f.id === format,
      }))
    );

  const downloadBtn = new ButtonBuilder()
    .setCustomId('btn_download')
    .setLabel('Baixar')
    .setEmoji('⬇️')
    .setStyle(ButtonStyle.Success)
    .setDisabled(disabled);

  const cancelBtn = new ButtonBuilder()
    .setCustomId('btn_cancel')
    .setLabel('Cancelar')
    .setEmoji('✖️')
    .setStyle(ButtonStyle.Secondary)
    .setDisabled(disabled);

  return [
    new ActionRowBuilder().addComponents(qualityMenu),
    new ActionRowBuilder().addComponents(formatMenu),
    new ActionRowBuilder().addComponents(downloadBtn, cancelBtn),
  ];
}

function buildHelpEmbed() {
  const platformsList = SUPPORTED_PLATFORMS.map((p) => p.name).join(' • ');
  return new EmbedBuilder()
    .setColor(0x57f287)
    .setTitle('🎬 Bot Downloader de Vídeos')
    .setDescription(
      'Envie qualquer link de vídeo ou áudio no chat que eu vou te oferecer as opções de **qualidade** e **formato** — ou use o comando `/baixar` para ir direto!'
    )
    .addFields(
      { name: '🌐 Plataformas detectadas automaticamente', value: platformsList },
      {
        name: '⚡ Comando rápido',
        value: '`/baixar url:<link> qualidade:<opção> formato:<opção>`',
      },
      {
        name: '🎚️ Qualidades & Formatos',
        value:
          'Qualidades: `Melhor`, `1080p`, `720p`, `480p`, `360p`, `Somente áudio`\n' +
          'Formatos: `MP4`, `MKV`, `WEBM`, `MP3`, `M4A`',
      },
      {
        name: '🗜️ Compressão automática',
        value:
          'Se o vídeo ultrapassar o limite de upload do servidor, tento comprimir automaticamente com `ffmpeg` antes de enviar.',
      }
    );
}

module.exports = {
  buildSelectionEmbed,
  buildSelectionComponents,
  buildHelpEmbed,
};
