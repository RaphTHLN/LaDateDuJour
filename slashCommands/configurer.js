const { SlashCommandBuilder, ChannelType, MessageFlags, EmbedBuilder, PermissionFlagsBits, InteractionContextType, ApplicationIntegrationType } = require('discord.js');
const configManager = require('../config_manager');
const { geocodeCity } = require('../weather_helper');

module.exports = {
    enabled: true,
    data: new SlashCommandBuilder()
        .setName('configurer')
        .setDescription('Configure le bot pour ce serveur')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .setContexts(InteractionContextType.Guild)
        .setIntegrationTypes([ApplicationIntegrationType.GuildInstall])
        .addSubcommand(subcommand =>
            subcommand
                .setName('canal')
                .setDescription('Définir le canal où envoyer les messages quotidiens')
                .addChannelOption(option =>
                    option.setName('canal')
                        .setDescription('Le canal de destination')
                        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
                        .setRequired(true)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('role')
                .setDescription('Définir le rôle à mentionner (optionnel)')
                .addRoleOption(option =>
                    option.setName('role')
                        .setDescription('Le rôle à mentionner')
                        .setRequired(false)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('role-anniversaire')
                .setDescription('Rôle donné aux membres le jour de leur anniversaire (vide pour désactiver)')
                .addRoleOption(option =>
                    option.setName('role')
                        .setDescription('Le rôle à donner pendant la journée')
                        .setRequired(false)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('heure')
                .setDescription('Heure locale d’envoi du message quotidien (0 = minuit)')
                .addIntegerOption(option =>
                    option.setName('heure')
                        .setDescription('Heure d’envoi, de 0 à 23')
                        .setRequired(true)
                        .setMinValue(0)
                        .setMaxValue(23)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('ville')
                .setDescription('Ville de la météo du message quotidien (vide : météo France)')
                .addStringOption(option =>
                    option.setName('nom')
                        .setDescription('Exemple : Lausanne, Montréal, Lyon')
                        .setMaxLength(100)
                        .setRequired(false)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('fuseau')
                .setDescription('Définir le fuseau horaire IANA du serveur')
                .addStringOption(option =>
                    option.setName('timezone')
                        .setDescription('Exemple : Europe/Paris, Europe/Zurich ou America/Montreal')
                        .setRequired(true)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('sections')
                .setDescription('Afficher ou masquer une section du message quotidien')
                .addStringOption(option =>
                    option.setName('section')
                        .setDescription('La section à modifier')
                        .setRequired(true)
                        .addChoices(...Object.entries(configManager.OPTIONAL_SECTIONS)
                            .map(([value, name]) => ({ name, value }))))
                .addBooleanOption(option =>
                    option.setName('afficher')
                        .setDescription('Afficher (vrai) ou masquer (faux) cette section')
                        .setRequired(true)))
        .addSubcommand(subcommand =>
            subcommand
                .setName('voir')
                .setDescription('Affiche la configuration actuelle'))
        .addSubcommand(subcommand =>
            subcommand
                .setName('activer')
                .setDescription('Active les envois pour ce serveur'))
        .addSubcommand(subcommand =>
            subcommand
                .setName('desactiver')
                .setDescription('Désactive les envois pour ce serveur')),

    /**
     * @param {Interaction} interaction
     */
    async run(interaction) {
        // Vérifier les permissions
        // interaction.member est null en message privé : on s'appuie sur memberPermissions.
        if (!interaction.inGuild() || !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
            return interaction.reply({
                content: '❌ Vous devez être administrateur, sur un serveur, pour utiliser cette commande.',
                flags: MessageFlags.Ephemeral
            });
        }

        const guildId = interaction.guildId;
        const subcommand = interaction.options.getSubcommand();

        if (subcommand === 'canal') {
            const channel = interaction.options.getChannel('canal');

            try {
                const current = configManager.getServer(guildId);
                configManager.addOrUpdateServer(
                    guildId,
                    channel.id,
                    current?.role_id || null,
                    current?.timezone || 'Europe/Paris'
                );

                const embed = new EmbedBuilder()
                    .setColor(0x10b981)
                    .setTitle('✅ Configuration mise à jour')
                    .setDescription(`Canal de destination: <#${channel.id}>`)
                    .setFooter({ text: 'Configuration sauvegardée' });

                return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
            } catch (error) {
                console.error('Erreur config:', error);
                return interaction.reply({
                    content: '❌ Une erreur est survenue lors de la configuration.',
                    flags: MessageFlags.Ephemeral
                });
            }
        }

        if (subcommand === 'role') {
            const role = interaction.options.getRole('role');
            const server = configManager.getServer(guildId);

            if (!server) {
                return interaction.reply({
                    content: '❌ Aucun canal n\'est configuré. Utilisez `/configurer canal` d\'abord.',
                    flags: MessageFlags.Ephemeral
                });
            }

            try {
                configManager.addOrUpdateServer(
                    guildId,
                    server.channel_id,
                    role?.id || null,
                    server.timezone || 'Europe/Paris'
                );

                const embed = new EmbedBuilder()
                    .setColor(0x10b981)
                    .setTitle('✅ Rôle mis à jour')
                    .setDescription(role ? `Rôle à mentionner: <@&${role.id}>` : 'Aucun rôle à mentionner')
                    .setFooter({ text: 'Configuration sauvegardée' });

                return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
            } catch (error) {
                console.error('Erreur config:', error);
                return interaction.reply({
                    content: '❌ Une erreur est survenue lors de la configuration.',
                    flags: MessageFlags.Ephemeral
                });
            }
        }

        if (subcommand === 'role-anniversaire') {
            const role = interaction.options.getRole('role');
            const server = configManager.getServer(guildId);
            if (!server) {
                return interaction.reply({
                    content: '❌ Aucun canal n’est configuré. Utilisez `/configurer canal` d’abord.',
                    flags: MessageFlags.Ephemeral
                });
            }
            if (role && (role.id === guildId || role.managed)) {
                return interaction.reply({ content: '❌ Ce rôle ne peut pas être attribué.', flags: MessageFlags.Ephemeral });
            }
            if (role && !role.editable) {
                return interaction.reply({
                    content: '❌ Je ne peux pas gérer ce rôle : il doit être placé sous mon rôle, et j’ai besoin de la permission « Gérer les rôles ».',
                    flags: MessageFlags.Ephemeral
                });
            }

            // L'ancien rôle est retiré à ceux qui l'ont encore aujourd'hui.
            if (server.birthday_role_id) {
                for (const userId of configManager.getBirthdayRoleHolders(server)) {
                    await interaction.guild.members.removeRole({ user: userId, role: server.birthday_role_id }).catch(() => {});
                }
            }
            configManager.setBirthdayRole(guildId, role?.id || null);
            return interaction.reply({
                content: role
                    ? `✅ Le rôle <@&${role.id}> sera donné aux membres le jour de leur anniversaire, à l’envoi du message quotidien.`
                    : '✅ Rôle d’anniversaire désactivé.',
                allowedMentions: { parse: [] },
                flags: MessageFlags.Ephemeral
            });
        }

        if (subcommand === 'heure') {
            const server = configManager.getServer(guildId);
            if (!server) {
                return interaction.reply({
                    content: '❌ Aucun canal n’est configuré. Utilisez `/configurer canal` d’abord.',
                    flags: MessageFlags.Ephemeral
                });
            }

            const hour = interaction.options.getInteger('heure');
            configManager.setSendHour(guildId, hour);
            return interaction.reply({
                content: `✅ Le message quotidien sera envoyé à ${hour} h (fuseau \`${server.timezone || 'Europe/Paris'}\`).`,
                flags: MessageFlags.Ephemeral
            });
        }

        if (subcommand === 'ville') {
            const server = configManager.getServer(guildId);
            if (!server) {
                return interaction.reply({
                    content: '❌ Aucun canal n’est configuré. Utilisez `/configurer canal` d’abord.',
                    flags: MessageFlags.Ephemeral
                });
            }

            const query = interaction.options.getString('nom')?.trim();
            if (!query) {
                configManager.setWeatherCity(guildId, null);
                return interaction.reply({ content: '✅ Météo locale désactivée : retour à l’image météo France.', flags: MessageFlags.Ephemeral });
            }

            await interaction.deferReply({ flags: MessageFlags.Ephemeral });
            let place;
            try {
                place = await geocodeCity(query);
            } catch (error) {
                console.error('Erreur de géocodage:', error.message);
                return interaction.editReply('❌ Le service météo ne répond pas, réessayez plus tard.');
            }
            if (!place) {
                return interaction.editReply('❌ Ville introuvable. Essayez avec un autre nom ou ajoutez le pays (ex. « Paris, France »).');
            }

            configManager.setWeatherCity(guildId, place);
            return interaction.editReply(`✅ Météo locale : **${place.label}**.`);
        }

        if (subcommand === 'fuseau') {
            const timezone = interaction.options.getString('timezone');
            const server = configManager.getServer(guildId);
            if (!server) {
                return interaction.reply({
                    content: '❌ Aucun canal n’est configuré. Utilisez `/configurer canal` d’abord.',
                    flags: MessageFlags.Ephemeral
                });
            }

            try {
                new Intl.DateTimeFormat('fr-FR', { timeZone: timezone }).format();
            } catch {
                return interaction.reply({
                    content: `❌ Le fuseau \`${timezone}\` n’est pas un fuseau IANA valide.`,
                    flags: MessageFlags.Ephemeral
                });
            }

            configManager.addOrUpdateServer(guildId, server.channel_id, server.role_id, timezone);
            return interaction.reply({
                content: `✅ Fuseau horaire mis à jour : \`${timezone}\`.`,
                flags: MessageFlags.Ephemeral
            });
        }

        if (subcommand === 'sections') {
            const server = configManager.getServer(guildId);
            if (!server) {
                return interaction.reply({
                    content: '❌ Aucun canal n’est configuré. Utilisez `/configurer canal` d’abord.',
                    flags: MessageFlags.Ephemeral
                });
            }

            const section = interaction.options.getString('section');
            const afficher = interaction.options.getBoolean('afficher');
            configManager.setSectionEnabled(guildId, section, afficher);
            return interaction.reply({
                content: `✅ Section **${configManager.OPTIONAL_SECTIONS[section]}** ${afficher ? 'affichée' : 'masquée'} dans le message quotidien.`,
                flags: MessageFlags.Ephemeral
            });
        }

        if (subcommand === 'voir') {
            const server = configManager.getServer(guildId);

            if (!server) {
                return interaction.reply({
                    content: '❌ Ce serveur n\'a pas encore été configuré. Utilisez `/configurer canal`.',
                    flags: MessageFlags.Ephemeral
                });
            }

            const embed = new EmbedBuilder()
                .setColor(0x3b82f6)
                .setTitle('⚙️ Configuration actuelle')
                .addFields(
                    { name: 'Canal', value: `<#${server.channel_id}>`, inline: true },
                    { name: 'Rôle', value: server.role_id ? `<@&${server.role_id}>` : 'Aucun', inline: true },
                    { name: 'Rôle d’anniversaire', value: server.birthday_role_id ? `<@&${server.birthday_role_id}>` : 'Aucun', inline: true },
                    { name: 'Fuseau horaire', value: server.timezone || 'Europe/Paris', inline: true },
                    { name: 'Heure d’envoi', value: `${server.send_hour ?? 0} h`, inline: true },
                    { name: 'Météo', value: server.weather_city || 'France (image)', inline: true },
                    { name: 'Statut', value: server.enabled ? '✅ Actif' : '❌ Inactif', inline: true },
                    {
                        name: 'Sections masquées',
                        value: [...configManager.getDisabledSections(server)]
                            .map(id => configManager.OPTIONAL_SECTIONS[id] || id).join(', ') || 'Aucune',
                        inline: false
                    },
                    { name: 'Configuré le', value: `<t:${Math.floor(new Date(server.created_at).getTime() / 1000)}:f>`, inline: false }
                )
                .setFooter({ text: 'Configuration du serveur' });

            return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
        }

        if (subcommand === 'activer') {
            const server = configManager.getServer(guildId);

            if (!server) {
                return interaction.reply({
                    content: '❌ Ce serveur n\'a pas encore été configuré. Utilisez `/configurer canal`.',
                    flags: MessageFlags.Ephemeral
                });
            }

            if (server.enabled) {
                return interaction.reply({
                    content: '✅ Le serveur est déjà actif.',
                    flags: MessageFlags.Ephemeral
                });
            }

            configManager.enableServer(guildId);

            const embed = new EmbedBuilder()
                .setColor(0x10b981)
                .setTitle('✅ Serveur activé')
                .setDescription('Les messages quotidiens seront envoyés à partir de demain.')
                .setFooter({ text: 'Configuration mise à jour' });

            return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
        }

        if (subcommand === 'desactiver') {
            const server = configManager.getServer(guildId);

            if (!server) {
                return interaction.reply({
                    content: '❌ Ce serveur n\'a pas encore été configuré.',
                    flags: MessageFlags.Ephemeral
                });
            }

            if (!server.enabled) {
                return interaction.reply({
                    content: '✅ Le serveur est déjà inactif.',
                    flags: MessageFlags.Ephemeral
                });
            }

            configManager.disableServer(guildId);

            const embed = new EmbedBuilder()
                .setColor(0xef4444)
                .setTitle('⛔ Serveur désactivé')
                .setDescription('Les messages quotidiens ne seront plus envoyés.')
                .setFooter({ text: 'Configuration mise à jour' });

            return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
        }
    }
};
