// The settings under the names the website's code (site/src) reads them by.

/** Without Discord nobody has this account, so nobody can become the owner through it. */
const NOBODY = '100000000000000000';

export function environment({ config, keys, db }) {
  return {
    DB: db,
    HOST_KEY: keys.host,
    SITE_KEY: keys.site,
    PASSWORD_PEPPER: keys.pepper,
    CONSOLE_CATALOG: null,
    OWNER_DISCORD_ID: config.discord?.owner ?? NOBODY,
    JOIN_ADDRESS: config.join ?? null,
    MAP_ORIGIN: config.map ? config.map.address.replace(/\/+$/, '') : null,
    ...(config.discord ? discordNames(config.discord) : {}),
    ...(config.turnstile ? turnstileNames(config.turnstile) : {}),
  };
}

function discordNames(discord) {
  return {
    DISCORD_CLIENT_ID: discord.clientId,
    DISCORD_CLIENT_SECRET: discord.clientSecret,
    DISCORD_PUBLIC_KEY: discord.publicKey,
    DISCORD_GUILD_ID: discord.guild,
    DISCORD_CHANNEL_ID: discord.channel,
  };
}

function turnstileNames(turnstile) {
  return { TURNSTILE_SITE_KEY: turnstile.siteKey, TURNSTILE_SECRET: turnstile.secret };
}
