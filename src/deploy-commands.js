require('dotenv').config();
const { REST, Routes, SlashCommandBuilder } = require('discord.js');
const { QUALITIES, FORMATS } = require('./config');

const token = process.env.DISCORD_TOKEN;
const clientId = process.env.CLIENT_ID;
const guildId = process.env.GUILD_ID;

if (!token || !clientId) {
  console.error('❌ Defina DISCORD_TOKEN e CLIENT_ID no arquivo .env antes de rodar npm run deploy.');
  process.exit(1);
}

const commands = [
  new SlashCommandBuilder()
    .setName('baixar')
    .setDescription('Baixa vídeo ou áudio de redes sociais (TikTok, X, Instagram, YouTube, etc.)')
    .addStringOption((opt) =>
      opt
        .setName('url')
        .setDescription('Link do vídeo ou post')
        .setRequired(true)
    )
    .addStringOption((opt) =>
      opt
        .setName('qualidade')
        .setDescription('Qualidade desejada')
        .setRequired(false)
        .addChoices(...QUALITIES.map((q) => ({ name: q.label, value: q.id })))
    )
    .addStringOption((opt) =>
      opt
        .setName('formato')
        .setDescription('Formato de saída')
        .setRequired(false)
        .addChoices(...FORMATS.map((f) => ({ name: f.label, value: f.id })))
    ),
  new SlashCommandBuilder()
    .setName('ajuda')
    .setDescription('Mostra as plataformas suportadas e como usar o bot'),
].map((cmd) => cmd.toJSON());

const rest = new REST({ version: '10' }).setToken(token);

(async () => {
  try {
    console.log('🔄 Registrando comandos slash...');
    if (guildId) {
      await rest.put(Routes.applicationGuildCommands(clientId, guildId), { body: commands });
      console.log(`✅ Comandos registrados com sucesso no servidor ${guildId}!`);
    } else {
      await rest.put(Routes.applicationCommands(clientId), { body: commands });
      console.log('✅ Comandos registrados globalmente (pode levar alguns minutos para aparecer).');
    }
  } catch (err) {
    console.error('❌ Erro ao registrar comandos:', err);
    process.exit(1);
  }
})();
