// The last question before a website account is deleted.
import { esc } from '../friends/page-parts.js';

/** `onDelete` runs only after "Delete account"; Cancel and Escape change nothing. */
export function askToDeleteAccount(person, onDelete) {
  const dialog = document.createElement('dialog');
  dialog.className = 'confirm-identity';
  dialog.setAttribute('aria-labelledby', 'delete-title');
  dialog.innerHTML = `<form method="dialog" class="account-form">
        <h2 id="delete-title">Delete website account?</h2>
        <strong>${esc(person.name)}${person.username ? ' · @' + esc(person.username) : ''}</strong>
        <p>Sign out everywhere · Remove rank and player link</p>
        <p>Minecraft data unchanged · No undo</p>
        <div class="confirm-buttons"><button class="mc-button" value="cancel" autofocus>Cancel</button>
        <button class="mc-button danger" value="delete">Delete account</button></div></form>`;

  dialog.addEventListener('close', () => {
    dialog.remove();
    if (dialog.returnValue === 'delete') onDelete();
  }, { once: true });
  document.body.append(dialog);
  dialog.showModal();
}
