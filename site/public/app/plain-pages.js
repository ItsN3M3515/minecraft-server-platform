// Pages with only text: Legal and contact, the gate before a page you may not open, and "not found".
import { owner } from '../model.js';
import { site } from '../identity.js';
import { esc, icon, routeLink } from './html.js';
import { friends } from './state.js';
import { sectionOf } from './routes.js';

export function notFoundPage() {
  return [
    '<section class="panel empty-state void-page"><h1>Page not found.</h1>',
    `<a class="mc-button primary" href="#/servers">Back to servers ${icon('arrow')}</a></section>`,
  ].join('');
}

export function gatePage(route) {
  const { title, button } = gateText(route.gate, sectionOf(route.section).name);
  return `<section class="panel empty-state void-page gate-page"><h1>${title}</h1>${button}</section>`;
}

function gateText(gate, name) {
  if (gate === 'wait') return { title: 'One moment…', button: '' };
  if (gate === 'login') {
    return {
      title: `Log in to open ${name}`,
      button: '<a class="mc-button primary" id="gate-login" href="#/login">Log in</a>',
    };
  }
  return {
    title: `${name} is not for your rank`,
    button: `<a class="mc-button primary" href="${routeLink('overview')}">Back to the server</a>`,
  };
}

export function legalPage() {
  return `<section class="panel legal-page"><h1>Legal and contact</h1>
    <p>${esc(site.name)} is an independent fan project for a private Minecraft server. This is not an official Minecraft website, and it is not affiliated with or endorsed by Mojang or Microsoft.</p>
    <h2>Fan content and fair use</h2><p>Minecraft is referenced to identify the game this project supports. Its name and related trademarks remain the property of Mojang and Microsoft.</p>
    <p>This project aims to follow the <a href="https://www.minecraft.net/en-us/usage-guidelines" target="_blank" rel="noopener noreferrer">Minecraft Usage Guidelines</a>. Any fair use or fair dealing exception depends on applicable law and the specific use; this notice does not grant permission to reuse Minecraft content.</p>
    <h2>Minecraft names and creatures</h2><p>Minecraft and its names, characters and worlds belong to Mojang and Microsoft. The creatures and scenery shown here are fan art drawn for this site and are not official art.</p>
    <h2>Player skins</h2><p>Player-created skins are displayed as profile artwork. Rights remain with their respective creators.</p>
    <h2>Lettering</h2><p>Text uses the Monocraft font, under the SIL Open Font License. It is not an official Mojang font.</p>
    <h2>Who runs this site</h2><p>This personal, unpaid project is run by ${owner.name}, who is responsible for this site and the server. Mojang and Microsoft do not operate it.</p>
    <a class="mc-button" href="#/servers">Back to servers ${icon('arrow')}</a>
    ${contact()}</section>`;
}

function contact() {
  return [
    '<section class="legal-contact" aria-labelledby="legal-contact-title">',
    '<h2 id="legal-contact-title">Contact</h2>',
    friends ? contactInPerson() : contactByEmail(),
    '</section>',
  ].join('');
}

function contactInPerson() {
  return '<p>For questions or concerns about this site, message the person who runs this server.</p>';
}

function contactByEmail() {
  return [
    '<p>For questions or concerns about this site:</p>',
    '<details><summary>Show contact email</summary>',
    `<p><a href="mailto:${owner.contact}">${owner.contact}</a></p></details>`,
  ].join('');
}
