const { Client, MessageFlags } = require("discord.js")
const fs = require("fs")
const slashCommands = {}
let config = {}

function isDevelopmentMode() {
    return process.env.DEBUG_MODE === "1" || process.env.DEBUG_MODE === "true";
}

function loadCommands() {
    if (!fs.existsSync("./slashCommands")) {
        console.warn("Dossier slashCommands introuvable.");
        return;
    }

    for (const file of fs.readdirSync("./slashCommands").filter(name => name.endsWith(".js"))) {
        const command = require("./slashCommands/" + file);
        if (!command.enabled) continue;
        console.log("Loaded " + file);
        slashCommands[file.split(".")[0]] = command;
    }
}

/**
 *
 * @param {Client} client
 * @returns
 */
async function init(client) {
    config = fs.existsSync("./config.json") ? require("./config.json") : {}

    loadCommands();

    if (!isDevelopmentMode()) {
        try {
            const count = await deployGlobalCommands(client);
            console.log(`🌍 ${count} commandes globales synchronisées automatiquement.`);
        } catch (error) {
            // Command execution and the daily scheduler must still start if Discord
            // temporarily rejects command registration.
            console.error("Erreur lors de la synchronisation automatique des commandes globales:", error);
        }

        // Les commandes globales couvrent tous les serveurs. Les anciennes versions les
        // enregistraient aussi par serveur à l'arrivée du bot, ce qui les affichait en double.
        await Promise.all(client.guilds.cache.map(guild =>
            guild.commands.set([]).catch(error =>
                console.error(`Impossible de retirer les commandes du serveur ${guild.id}:`, error.message))
        ));
    }

    // Quand le bot quitte (ou est retiré d'un) serveur, on supprime les données personnelles
    // qui y étaient liées (anniversaires, événements) ainsi que la configuration du serveur.
    client.on("guildDelete", guild => {
        try {
            const purged = require("./database_manager").deleteGuildData(guild.id)
            require("./config_manager").deleteServer(guild.id)
            console.log(`🗑️ Données du serveur ${guild.id} supprimées (${purged.birthdays} anniversaire(s), ${purged.events} événement(s))`)
        } catch (error) {
            console.error(`Erreur lors de la suppression des données du serveur ${guild.id}:`, error)
        }
    })

    client.on("interactionCreate", async interaction => {
        if (!interaction.isCommand()) return
        const cmd = slashCommands[interaction.commandName]
        if (!cmd) return
        try {
            await cmd.run(interaction, client)
        } catch (error) {
            // Une erreur dans une commande ne doit jamais faire tomber le bot.
            console.error(`Erreur dans la commande /${interaction.commandName}:`, error)
            const payload = { content: "❌ Une erreur est survenue.", flags: MessageFlags.Ephemeral }
            try {
                if (interaction.deferred || interaction.replied) await interaction.followUp(payload)
                else await interaction.reply(payload)
            } catch (replyError) {
                console.error("Impossible de répondre à l'interaction:", replyError.message)
            }
        }
    })

    client.on("messageCreate", async (message) => {
      try {
        const prefix = "LDDJ!"
        // Ignorer les bots, les webhooks (message.member vaut null) et les messages hors serveur.
        if (message.author.bot || message.webhookId || !message.guild || !message.member) return
        if (!message.content.startsWith(prefix)) return
        const args = message.content.slice(prefix.length).split(/ +/)
        const command = args[0]?.toLowerCase()
        if (message.content === "LDDJ!deploy") {
            if (!config.devs?.includes(message.author.id)) return message.channel.send({content:"Vous n'avez pas la permission"})
            if (!fs.existsSync("./slashCommands")) return message.channel.send("Aucune commande trouvée.")
            const count = await deployCommands(message.guild);
            message.channel.send(`${count} commandes ont été enregistrées.`)
        }
        else if (message.content === "LDDJ!deployglobal") {
            if (!config.devs?.includes(message.author.id)) {
                return message.channel.send("Vous n'avez pas la permission");
            }

            const count = await deployGlobalCommands(client);
            message.channel.send(`🌍 ${count} commandes globales déployées ! (peut prendre du temps à apparaître)`);
        }
        else if (message.content === "LDDJ!send") {
            if (!config.devs?.includes(message.author.id)) return message.channel.send({content:"Vous n'avez pas la permission"})
            try {
                await message.channel.send("🚀 Envoi de la date du jour sur tous les serveurs...");
                const { sendDailyMessageManually } = require("./index.js");
                await sendDailyMessageManually();
                await message.channel.send("✅ Envoi terminé avec succès!");
            } catch (err) {
                console.error("Erreur LDDJ!send:", err);
                await message.channel.send(`❌ Erreur: ${err.message}`);
            }
        }
        else if (command === "actussend") {
            if (!config.devs?.includes(message.author.id)) return message.channel.send({content:"Vous n'avez pas la permission"})

            try {
                const newsConfig = require("./news_config_manager");
                const newsManager = require("./news_manager");

                await message.channel.send("📰 Envoi des actualités sur tous les serveurs configurés...");

                const enabledServers = newsConfig.getEnabledNewsServers();

                if (enabledServers.length === 0) {
                    return message.channel.send("⚠️ Aucun serveur n'a les actualités configurées.");
                }

                let successCount = 0;
                let failCount = 0;

                for (const serverConfig of enabledServers) {
                    try {
                        const channel = await client.channels.fetch(serverConfig.channel_id);
                        const newsContent = await newsManager.getDailyNewsSection();
                        if (!newsContent) throw new Error('aucune actualité disponible');
                        await channel.send(newsContent);
                        successCount++;
                        console.log(`✅ Actualités envoyées au serveur ${serverConfig.guild_id}`);
                    } catch (error) {
                        failCount++;
                        console.error(`❌ Erreur serveur ${serverConfig.guild_id}:`, error.message);
                    }
                }

                await message.channel.send(
                    `✅ **Actualités envoyées!**\n\n` +
                    `✓ Succès: ${successCount} serveur(s)\n` +
                    `✗ Échecs: ${failCount} serveur(s)`
                );
            } catch (err) {
                console.error("Erreur LDDJ!actusSend:", err);
                await message.channel.send(`❌ Erreur: ${err.message}`);
            }
        }
      } catch (error) {
        console.error("Erreur dans le gestionnaire de messages:", error)
      }
    })
}

async function deployCommands(guild) {
    let count = 0;
    for (const file of fs.readdirSync("./slashCommands").filter(file => file.endsWith(".js"))) {
        const cmd = require("./slashCommands/" + file)
        if (cmd.enabled) {
            await guild.commands.create(cmd.data.toJSON());
            count++;
        }
    }
    console.log(`${count} commandes déployées sur ${guild.name}`);
    return count;
}

async function deployGlobalCommands(client) {
    const commands = [];

    for (const file of fs.readdirSync("./slashCommands").filter(file => file.endsWith(".js"))) {
        const cmd = require("./slashCommands/" + file);
        if (cmd.enabled) {
            commands.push(cmd.data.toJSON());
        }
    }

    await client.application.commands.set(commands);

    console.log(`🌍 ${commands.length} commandes déployées globalement`);
    return commands.length;
}

module.exports = { init, isDevelopmentMode, deployGlobalCommands }
