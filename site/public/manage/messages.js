// Plain sentences for the error codes that the host, the website and its connection to the server answer with.

const MESSAGES = {
  AUTOSAVE_OFF: 'Autosave is off. Type save-on in the console.',
  CONSOLE_CLOSED: 'The console closed. Check the server.',
  FILES_UNAVAILABLE: 'This connection has no files.',
  FILE_DAMAGED: 'The file on the server is damaged.',
  FILE_TOO_LARGE: 'The file is too large.',
  HOST_ANSWER_UNREADABLE: 'The host gave an unreadable answer.',
  HOST_KEY_REFUSED: 'The host refused the API key.',
  HOST_NOT_FOUND: 'The host does not know this server or file.',
  HOST_RATE_LIMIT: 'Too many requests to the host. Wait a minute.',
  HOST_REFUSED: 'The host refused the request.',
  HOST_UNREACHABLE: 'The host did not answer.',
  INVALID_MOD: 'That mod is not there, or both copies exist.',
  JUST_STOPPED: 'The server stopped a moment ago. Wait a minute.',
  NOT_STARTED_HERE: 'The server was started outside this website.',
  NOT_SUPPORTED: 'This connection cannot do that.',
  ONLY_PARTLY: 'Only partly replaced. Restore the newest backup.',
  SAVE_TIMEOUT: 'The server did not confirm the save.',
  SETTINGS_UNAVAILABLE: 'server.properties was not found.',
  STATUS_UNKNOWN: 'The state of the server is unknown.',
  SERVER_STOPPED: 'The server is off.',
  SERVER_RUNNING: 'Stop the server first.',
  WORLD_IN_USE: 'Stop the server first.',
  NAME_TAKEN: 'Something with that name already exists here.',
  NAME_DENIED: 'Names cannot contain slashes, control characters or leading/trailing spaces.',
  NOT_FOUND: 'Not found.',
  NOT_A_FOLDER: 'That is not a folder.',
  NOT_A_FILE: 'That is not a file.',
  PATH_DENIED: 'That item is protected.',
  DISK_FULL: 'Not enough free space on the host for this upload.',
  UPLOAD_INCOMPLETE: 'Upload interrupted. Nothing was replaced.',
  UPLOAD_TOO_LARGE: 'That file is too large to upload here.',
  NOT_A_WORLD: 'Not a Minecraft world (no level.dat). Nothing was replaced.',
  BAD_ARCHIVE: 'The archive could not be unpacked. Nothing was replaced.',
  WORLD_TYPE: 'Worlds upload as .zip, .tar, .tar.gz or .tgz.',
  DOWNLOAD_DENIED: 'This file holds secrets or addresses and cannot be downloaded.',
  INVALID_SETTING: 'A value is out of range. Nothing was saved.',
  EXAMPLE: 'Example data: nothing is sent.',
  USE_SERVER_CONTROLS: 'Use the Stop or Restart button.',
  FILE_CHANGED: 'Changed on the server meanwhile. Nothing was saved. Reload it.',
  INVALID_JSON: 'That is not valid JSON. Nothing was saved.',
  EDIT_DENIED: 'This file cannot be edited from the panel.',
  PLAYER_NOT_FOUND: 'No Minecraft account has that name.',
  ACTION_IN_PROGRESS: 'Another server task is running. Try again when it finishes.',
  CONSOLE_UNAVAILABLE: 'The console did not accept the command.',
  BACKUP_FAILED: 'The backup did not finish. Nothing was changed.',
  RESTORE_FAILED: 'The restore did not finish. The current world was kept.',
  NOT_IN_BACKUP: 'Backup incomplete. Nothing was replaced.',
  PLAN_CHANGED: 'Newer versions came out. Nothing was changed. Check again.',
  UPDATE_CHECK_FAILED: 'Update check failed. Nothing was changed.',
  UPDATE_TEST_FAILED: 'The test copy did not start. Nothing was installed.',
  UPDATE_GAVE_WAY: 'Update stopped: the server was started. Nothing was changed.',
  UPDATER_MISSING: 'Updater not installed on the host.',
  UPDATE_FAILED: 'The update did not finish. Check the version.',
  INVALID_LABEL: 'Up to 40 letters, numbers, spaces, dots or dashes.',
  INVALID_BACKUP: 'That backup id is not valid.',
  INVALID_WORLD: 'World title: up to 32 letters or numbers.',
  BACKUPS_UNAVAILABLE: 'The backup list could not be read on the host.',
  INVALID_REQUEST: 'The panel refused that request.',
  INVALID_GAMERULE: 'Invalid value. Nothing was changed.',
  NOT_CONFIRMED: 'The server did not confirm the change. Result unknown.',
  GAMERULES_UNAVAILABLE: 'The game rules file could not be read.',
  BACKUP_UNREADABLE: 'That backup could not be read for comparison.',
  INVALID_COMMAND: 'Commands are one line of up to 256 characters.',
  JOB_LOST: 'The website restarted. Result unknown.',
  ACTION_TIMEOUT: 'The host took too long to answer. Result unknown.',
  OWNER_ONLY: 'Preview: no server connection.',
  NETWORK: 'Could not reach the host. It may be asleep or offline.',
  NO_REPORT: 'No data from the host yet.',
  HOST_ASLEEP: 'The host is asleep.',
  HOST_SILENT: 'The host is not answering.',
  NOT_ALLOWED: "Your rank can't do this. Ask the owner.",
  LOGIN_REQUIRED: 'Log in first.',
  CONFIRM_REQUIRED: "Nothing was sent: confirm it's you first.",
  HOST_UNSURE: 'The host stopped answering. Result unknown.',
  TOO_MANY: 'Too many tries. Wait a few minutes.',
  UPLOAD_LIMIT: 'File too large.',
  SITE_NETWORK: 'Could not reach the site.',
};

const INSTALL_FAILED = 'INSTALL_FAILED';

export function message(code) {
  if (MESSAGES[code]) return MESSAGES[code];
  if (!String(code).startsWith(INSTALL_FAILED)) return 'Something went wrong on the host. Nothing else was changed.';

  // The reason follows the code: "INSTALL_FAILED: wrong version".
  const reason = String(code).slice(INSTALL_FAILED.length + ': '.length);
  return `Install failed: ${reason || 'no reason given'}`;
}

/** The notice for a refused request. */
export function refusal(result) {
  return { tone: 'warn', text: message(result?.error) };
}
