require('dotenv').config();
const {
  Client,
  GatewayIntentBits,
  Partials,
  Events,
  AttachmentBuilder,
  MessageFlags,
  EmbedBuilder,
} = require('discord.js');
const {
  getGuildMaxBytes,
  getDefaultQuality,
  getDefaultFormat,
  normalizeSelection,
  USER_COOLDOWN_MS,
  SUPPRESS_ORIGINAL_EMBED,
} = require('./config');
const { extractFirstSupportedUrl, normalizeUrl, detectPlatform } = require('./urlDetector');
const {
  cleanupTempDir,
  downloadMedia,
  humanSize,
  formatDuration,
} = require('./downloader');
const {
  buildSelectionEmbed,
  buildSelectionComponents,
  buildHelpEmbed,
} = require('./ui');

const token = process.env.DISCORD_TOKEN;
if (!token) {
  console.error('❌ DISCORD_TOKEN não encontrado. Copie .env.example para .env e preencha seu token.');
  process.exit(1);
}

cleanupTempDir();

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.DirectMessages,
  ],
  partials: [Partials.Channel],
});

const userCooldowns = new Map();
const activeUsers = new Set();

function checkUserRateLimit(userId) {
  if (activeUsers.has(userId)) {
    return '⏳ Você já tem um download em andamento. Aguarde ele terminar.';
  }
  const last = userCooldowns.get(userId) || 0;
  const remaining = USER_COOLDOWN_MS - (Date.now() - last);
  if (remaining > 0) {
    return `⏱️ Aguarde ${(remaining / 1000).toFixed(1)}s antes de iniciar outro download.`;
  }
  return null;
}

function buildResultSummary(result) {
  const parts = [];
  if (result.metadata?.title) {
    parts.push(`**${result.metadata.title.slice(0, 120)}**`);
  }

  const details = [
    `${result.quality.toUpperCase()}`,
    `${result.format.toUpperCase()}`,
    humanSize(result.fileSize),
  ];

  const duration = formatDuration(result.metadata?.duration);
  if (duration) details.push(duration);
  if (result.compressed) details.push('comprimido');

  parts.push(`ℹ️ ${details.join(' • ')}`);
  return parts.join('\n');
}

async function performDownloadAndReply({ userId, guild, url, quality, format, updateStatus, sendResult }) {
  activeUsers.add(userId);
  userCooldowns.set(userId, Date.now());

  const maxBytes = getGuildMaxBytes(guild);
  let result = null;

  try {
    result = await downloadMedia({
      url,
      quality,
      format,
      maxBytes,
      onStatus: updateStatus,
    });

    const attachment = new AttachmentBuilder(result.filePath, {
      name: result.attachmentName,
    });

    await sendResult({
      content: buildResultSummary(result),
      embeds: [],
      components: [],
      files: [attachment],
    });
  } finally {
    if (result?.cleanup) {
      result.cleanup();
    }
    activeUsers.delete(userId);
  }
}

client.once(Events.ClientReady, (readyClient) => {
  console.log(`✅ Bot online como ${readyClient.user.tag} em ${readyClient.guilds.cache.size} servidor(es).`);
});

client.on(Events.MessageCreate, async (message) => {
  if (message.author.bot) return;

  const detected = extractFirstSupportedUrl(message.content);
  if (!detected) return;

  const maxBytes = getGuildMaxBytes(message.guild);
  const maxLimitText = humanSize(maxBytes);

  let state = normalizeSelection(getDefaultQuality(), getDefaultFormat());

  let menuMessage;
  try {
    menuMessage = await message.reply({
      embeds: [
        buildSelectionEmbed({
          platform: detected.platform,
          quality: state.quality,
          format: state.format,
          maxLimitText,
        }),
      ],
      components: buildSelectionComponents(state),
      allowedMentions: { repliedUser: false },
    });
  } catch (err) {
    console.error('Erro ao enviar menu de seleção:', err.message);
    return;
  }

  const collector = menuMessage.createMessageComponentCollector({
    time: 120_000,
  });

  let finished = false;

  collector.on('collect', async (interaction) => {
    if (interaction.user.id !== message.author.id) {
      return interaction.reply({
        content: 'Apenas quem enviou o link pode escolher as opções deste download.',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (interaction.customId === 'select_quality') {
      state = normalizeSelection(interaction.values[0], state.format);
      return interaction.update({
        embeds: [
          buildSelectionEmbed({
            platform: detected.platform,
            quality: state.quality,
            format: state.format,
            maxLimitText,
          }),
        ],
        components: buildSelectionComponents(state),
      });
    }

    if (interaction.customId === 'select_format') {
      state = normalizeSelection(state.quality, interaction.values[0]);
      return interaction.update({
        embeds: [
          buildSelectionEmbed({
            platform: detected.platform,
            quality: state.quality,
            format: state.format,
            maxLimitText,
          }),
        ],
        components: buildSelectionComponents(state),
      });
    }

    if (interaction.customId === 'btn_cancel') {
      finished = true;
      collector.stop('cancelled');
      return interaction.update({
        content: '✖️ Download cancelado.',
        embeds: [],
        components: [],
      });
    }

    if (interaction.customId === 'btn_download') {
      const limitMsg = checkUserRateLimit(interaction.user.id);
      if (limitMsg) {
        return interaction.reply({ content: limitMsg, flags: MessageFlags.Ephemeral });
      }

      finished = true;
      collector.stop('started');

      await interaction.update({
        content: '⏳ Preparando download...',
        embeds: [],
        components: buildSelectionComponents({ ...state, disabled: true }),
      });

      try {
        await performDownloadAndReply({
          userId: interaction.user.id,
          guild: message.guild,
          url: detected.url,
          quality: state.quality,
          format: state.format,
          updateStatus: async (text) => {
            await menuMessage.edit({ content: text, embeds: [], components: [] }).catch(() => {});
          },
          sendResult: async (payload) => {
            await message.reply({
              ...payload,
              allowedMentions: { repliedUser: false },
            });
            await menuMessage.delete().catch(() => {});
            if (SUPPRESS_ORIGINAL_EMBED && message.guild && message.suppressEmbeds) {
              await message.suppressEmbeds(true).catch(() => {});
            }
          },
        });
      } catch (err) {
        await menuMessage
          .edit({
            embeds: [
              new EmbedBuilder()
                .setColor(0xed4245)
                .setTitle('❌ Falha no download')
                .setDescription(err.message || 'Erro inesperado ao baixar a mídia.'),
            ],
            content: '',
            components: [],
          })
          .catch(() => {});
      }
    }
  });

  collector.on('end', async (_, reason) => {
    if (finished || reason !== 'time') return;
    await menuMessage
      .edit({
        content: '⌛ Tempo esgotado. Reenvie o link se quiser baixar.',
        embeds: [],
        components: [],
      })
      .catch(() => {});
  });
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  if (interaction.commandName === 'ajuda') {
    return interaction.reply({ embeds: [buildHelpEmbed()], flags: MessageFlags.Ephemeral });
  }

  if (interaction.commandName === 'baixar') {
    const limitMsg = checkUserRateLimit(interaction.user.id);
    if (limitMsg) {
      return interaction.reply({ content: limitMsg, flags: MessageFlags.Ephemeral });
    }

    const rawUrl = interaction.options.getString('url', true);
    const normalized = normalizeUrl(rawUrl);
    if (!normalized) {
      return interaction.reply({
        content: '❌ Por favor, envie uma URL válida começando com `http://` ou `https://`.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const reqQuality = interaction.options.getString('qualidade') || getDefaultQuality();
    const reqFormat = interaction.options.getString('formato') || getDefaultFormat();
    const { quality, format } = normalizeSelection(reqQuality, reqFormat);
    const platform = detectPlatform(normalized) || 'Link externo';

    await interaction.reply({
      content: `⏳ Preparando download de **${platform}** em **${quality.toUpperCase()} / ${format.toUpperCase()}**...`,
    });

    try {
      await performDownloadAndReply({
        userId: interaction.user.id,
        guild: interaction.guild,
        url: normalized,
        quality,
        format,
        updateStatus: async (text) => {
          await interaction.editReply({ content: text, embeds: [], components: [] }).catch(() => {});
        },
        sendResult: async (payload) => {
          await interaction.editReply(payload);
        },
      });
    } catch (err) {
      await interaction
        .editReply({
          content: '',
          embeds: [
            new EmbedBuilder()
              .setColor(0xed4245)
              .setTitle('❌ Falha no download')
              .setDescription(err.message || 'Erro inesperado ao baixar a mídia.'),
          ],
        })
        .catch(() => {});
    }
  }
});

process.on('unhandledRejection', (err) => {
  console.error('Unhandled promise rejection:', err);
});

process.on('SIGINT', () => {
  cleanupTempDir();
  client.destroy();
  process.exit(0);
});

client.login(token);
