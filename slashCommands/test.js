const { CommandInteraction, Client, SlashCommandBuilder, InteractionContextType, ApplicationIntegrationType } = require("discord.js");

module.exports = {
    enabled: true,
    data: new SlashCommandBuilder().setName("testcmd").setDescription("Test command")
        .setContexts(InteractionContextType.Guild)
        .setIntegrationTypes([ApplicationIntegrationType.GuildInstall]),
    /**
     * 
     * @param {CommandInteraction} interaction 
     * @param {Client} client 
     */
    run: async (interaction, client) => {
        if (!interaction.guild) return interaction.reply({ content: 'Commande disponible uniquement sur un serveur.', ephemeral: true })
        interaction.reply(`Hello ! \nThis is ${client.user}, there is ${interaction.guild.commands.cache.size} registred commands in this guild. \n${new Date().toLocaleDateString()}`)
    }
}