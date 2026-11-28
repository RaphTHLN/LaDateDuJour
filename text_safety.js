// Nettoyage du texte qui ne vient pas de nous (articles NewsAPI, réponses d'une IA).
//
// Ce texte finit dans un prompt LLM (injection de prompt indirecte) puis dans un message
// publié sur tous les serveurs : on retire donc ce qui permettrait de tromper les lecteurs
// (liens, invitations Discord) ou de déclencher des pings (@everyone, @here, <@id>, <@&id>).

const INVISIBLE_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/g;
const MARKDOWN_LINK = /\[([^\]]*)\]\((?:<[^>]*>|[^)]*)\)/g;
const DISCORD_INVITE = /\b(?:discord\.gg|discord(?:app)?\.com\/invite)\/\S+/gi;
const URL_PATTERN = /(?:https?:\/\/|www\.)\S+/gi;
// <@id>, <@!id>, <@&id>, <#id>, </commande:id>, <:emoji:id>, <a:emoji:id>, <t:timestamp>
const DISCORD_SYNTAX = /<[@#\/][^>]*>|<a?:[^>]*>|<t:[^>]*>/g;
const BROADCAST_MENTION = /@(everyone|here)/gi;

function stripLinks(text) {
    return text
        .replace(MARKDOWN_LINK, '$1')
        .replace(DISCORD_INVITE, '')
        .replace(URL_PATTERN, '');
}

function neutralizeMentions(text) {
    return text
        .replace(DISCORD_SYNTAX, '')
        // Un caractère invisible casse le @ : même si une mention était autorisée, elle ne se résoudrait pas.
        .replace(BROADCAST_MENTION, '@\u200b$1');
}

function truncate(text, maxLength) {
    if (text.length <= maxLength) return text;
    return `${text.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
}

function clean(value) {
    return neutralizeMentions(stripLinks(String(value ?? '').replace(INVISIBLE_CHARS, '')));
}

/**
 * Texte d'une seule ligne (titre, description, nom de source) destiné à être inséré dans un prompt.
 * Les chevrons sont remplacés pour qu'un article ne puisse pas refermer la balise qui délimite les données.
 */
function sanitizeInline(value, maxLength = 300) {
    const text = clean(value)
        .replace(/</g, '‹')
        .replace(/>/g, '›')
        .replace(/\s+/g, ' ')
        .trim();
    return truncate(text, maxLength);
}

/** Texte multi-lignes (réponse d'une IA) destiné à être publié. */
function sanitizeBlock(value, maxLength = 1800) {
    const text = clean(value)
        .replace(/[ \t]+/g, ' ')
        .replace(/ ?\n ?/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    return truncate(text, maxLength);
}

module.exports = {
    neutralizeMentions,
    sanitizeBlock,
    sanitizeInline,
    stripLinks
};
