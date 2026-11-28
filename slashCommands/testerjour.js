const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags, InteractionContextType, ApplicationIntegrationType } = require('discord.js');

module.exports = {
    enabled: true,
    data: new SlashCommandBuilder()
        .setName('testerjour')
        .setDescription('Envoie manuellement la date du jour dans le canal configuré')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .setContexts(InteractionContextType.Guild)
        .setIntegrationTypes([ApplicationIntegrationType.GuildInstall]),

    async run(interaction) {
        // setDefaultMemberPermissions n'est qu'un réglage par défaut (modifiable par serveur,
        // ignoré en MP) : on vérifie donc aussi l'autorisation ici.
        if (!interaction.inGuild() || !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
            return interaction.reply({
                content: '❌ Cette commande est réservée aux administrateurs, sur un serveur.',
                flags: MessageFlags.Ephemeral
            });
        }

        await interaction.deferReply({ flags: MessageFlags.Ephemeral });

        try {
            const { sendDailyMessageForServer } = require('../index');
            const server = await sendDailyMessageForServer(interaction.guildId);
            await interaction.editReply(`✅ La date du jour a été envoyée dans <#${server.channel_id}>.`);
        } catch (error) {
            console.error('Erreur lors du test de la date du jour:', error);
            await interaction.editReply(`❌ Échec de l’envoi : ${error.message}`);
        }
    }
};
