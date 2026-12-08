// -----------------------------------------------------------------------------
// User-facing texts shown by the code (connection status, action results,
// widget content), in the four languages of the manifest. Gladys picks the
// user's language from these multi-language objects (`en` is the fallback).
// -----------------------------------------------------------------------------

import { ERROR_CODES } from './elmax/client.js';

const ERROR_MESSAGES = {
  not_configured: {
    en: 'Fill in your Elmax cloud account or the address of the panel.',
    fr: "Renseignez votre compte cloud Elmax ou l'adresse de la centrale.",
    de: 'Geben Sie Ihr Elmax-Cloud-Konto oder die Adresse der Zentrale ein.',
    es: 'Introduzca su cuenta en la nube de Elmax o la dirección de la central.',
  },
  [ERROR_CODES.INVALID_CREDENTIALS]: {
    en: 'Elmax refused the e-mail or the password.',
    fr: "Elmax a refusé l'e-mail ou le mot de passe.",
    de: 'Elmax hat die E-Mail-Adresse oder das Passwort abgelehnt.',
    es: 'Elmax rechazó el correo electrónico o la contraseña.',
  },
  [ERROR_CODES.INVALID_PIN]: {
    en: 'The panel refused the PIN.',
    fr: 'La centrale a refusé le code PIN.',
    de: 'Die Zentrale hat die PIN abgelehnt.',
    es: 'La central rechazó el PIN.',
  },
  [ERROR_CODES.INVALID_CODE]: {
    en: 'The panel refused the user code.',
    fr: 'La centrale a refusé le code utilisateur.',
    de: 'Die Zentrale hat den Benutzercode abgelehnt.',
    es: 'La central rechazó el código de usuario.',
  },
  [ERROR_CODES.PANEL_BUSY]: {
    en: 'The panel is busy, try again in a moment.',
    fr: 'La centrale est occupée, réessayez dans un instant.',
    de: 'Die Zentrale ist beschäftigt, versuchen Sie es gleich noch einmal.',
    es: 'La central está ocupada, inténtelo de nuevo en un momento.',
  },
  [ERROR_CODES.PANEL_NOT_FOUND]: {
    en: 'This panel is not in the Elmax account: check the panel ID.',
    fr: "Cette centrale n'est pas dans le compte Elmax : vérifiez l'identifiant.",
    de: 'Diese Zentrale ist nicht im Elmax-Konto: Prüfen Sie die Zentralen-ID.',
    es: 'Esta central no está en la cuenta de Elmax: compruebe el ID de la central.',
  },
  [ERROR_CODES.PANEL_OFFLINE]: {
    en: 'The panel is offline for the Elmax cloud.',
    fr: 'La centrale est hors ligne pour le cloud Elmax.',
    de: 'Die Zentrale ist für die Elmax-Cloud offline.',
    es: 'La central está desconectada de la nube de Elmax.',
  },
  [ERROR_CODES.CERTIFICATE_CHANGED]: {
    en: 'The panel certificate changed. If the panel was replaced or updated, click "Forget the panel certificate".',
    fr: 'Le certificat de la centrale a changé. Si elle a été remplacée ou mise à jour, cliquez sur « Oublier le certificat de la centrale ».',
    de: 'Das Zertifikat der Zentrale hat sich geändert. Wurde sie ersetzt oder aktualisiert, klicken Sie auf „Zertifikat der Zentrale vergessen“.',
    es: 'El certificado de la central ha cambiado. Si se sustituyó o actualizó, pulse «Olvidar el certificado de la central».',
  },
  unreachable: {
    en: 'The Elmax panel cannot be reached, check the integration logs.',
    fr: "La centrale Elmax est injoignable, consultez les logs de l'intégration.",
    de: 'Die Elmax-Zentrale ist nicht erreichbar, prüfen Sie die Protokolle der Integration.',
    es: 'No se puede contactar con la central Elmax, consulte los registros de la integración.',
  },
};

/** The message explaining why the panel could not be read. */
export function errorMessage(err) {
  return ERROR_MESSAGES[err?.code] ?? ERROR_MESSAGES.unreachable;
}

export const MESSAGES = {
  noUserCode: {
    en: 'Set the user code in the configuration to disarm.',
    fr: 'Renseignez le code utilisateur dans la configuration pour désarmer.',
    de: 'Geben Sie den Benutzercode in der Konfiguration ein, um unscharf zu schalten.',
    es: 'Introduzca el código de usuario en la configuración para desarmar.',
  },
  notArmable: (name) => ({
    en: `${name} cannot be armed: a zone is open.`,
    fr: `${name} ne peut pas être armée : une zone est ouverte.`,
    de: `${name} kann nicht scharf geschaltet werden: Eine Zone ist offen.`,
    es: `${name} no se puede armar: hay una zona abierta.`,
  }),
  modeUnavailable: (name, mode) => ({
    en: `${name} does not accept the mode ${mode}.`,
    fr: `${name} n'accepte pas le mode ${mode}.`,
    de: `${name} akzeptiert den Modus ${mode} nicht.`,
    es: `${name} no acepta el modo ${mode}.`,
  }),
  unknownArea: {
    en: 'This area is not on the panel.',
    fr: "Cette zone d'alarme n'existe pas sur la centrale.",
    de: 'Dieser Bereich existiert nicht auf der Zentrale.',
    es: 'Esta área no existe en la central.',
  },
  unknownScenario: (name) => ({
    en: `No scenario named "${name}" on the panel.`,
    fr: `Aucun scénario nommé « ${name} » sur la centrale.`,
    de: `Kein Szenario namens „${name}“ auf der Zentrale.`,
    es: `No hay ningún escenario llamado «${name}» en la central.`,
  }),
  connectionOk: (panel, transport, details) => ({
    en: `Connected to ${panel} (${transport}). ${details.en}`,
    fr: `Connecté à ${panel} (${transport}). ${details.fr}`,
    de: `Verbunden mit ${panel} (${transport}). ${details.de}`,
    es: `Conectado a ${panel} (${transport}). ${details.es}`,
  }),
  elementsFound: (areas, zones, outputs, covers, scenarios) => ({
    en: `${areas} areas, ${zones} zones, ${outputs} outputs, ${covers} covers, ${scenarios} scenarios.`,
    fr: `${areas} zones d'alarme, ${zones} zones, ${outputs} sorties, ${covers} volets, ${scenarios} scénarios.`,
    de: `${areas} Bereiche, ${zones} Zonen, ${outputs} Ausgänge, ${covers} Rollläden, ${scenarios} Szenarien.`,
    es: `${areas} áreas, ${zones} zonas, ${outputs} salidas, ${covers} persianas, ${scenarios} escenarios.`,
  }),
  cloudPanels: (list) => ({
    en: `Panels of the account: ${list}.`,
    fr: `Centrales du compte : ${list}.`,
    de: `Zentralen des Kontos: ${list}.`,
    es: `Centrales de la cuenta: ${list}.`,
  }),
  certificateForgotten: {
    en: 'Certificate forgotten: the next local connection trusts the panel again.',
    fr: 'Certificat oublié : la prochaine connexion locale refera confiance à la centrale.',
    de: 'Zertifikat vergessen: Die nächste lokale Verbindung vertraut der Zentrale erneut.',
    es: 'Certificado olvidado: la próxima conexión local volverá a confiar en la central.',
  },
  armed: {
    en: 'Arming requested.',
    fr: 'Armement demandé.',
    de: 'Scharfschaltung angefordert.',
    es: 'Armado solicitado.',
  },
  disarmed: {
    en: 'Disarming requested.',
    fr: 'Désarmement demandé.',
    de: 'Unscharfschaltung angefordert.',
    es: 'Desarmado solicitado.',
  },
  scenarioRun: (name) => ({
    en: `Scenario ${name} started.`,
    fr: `Scénario ${name} lancé.`,
    de: `Szenario ${name} gestartet.`,
    es: `Escenario ${name} iniciado.`,
  }),
  degraded: (reason) => ({
    en: `Local connection failed, using the cloud: ${reason.en}`,
    fr: `Connexion locale en échec, passage par le cloud : ${reason.fr}`,
    de: `Lokale Verbindung fehlgeschlagen, Cloud wird genutzt: ${reason.de}`,
    es: `Falló la conexión local, se usa la nube: ${reason.es}`,
  }),
  degradedToLocal: (reason) => ({
    en: `Cloud failed, using the local connection: ${reason.en}`,
    fr: `Cloud en échec, passage par la connexion locale : ${reason.fr}`,
    de: `Cloud fehlgeschlagen, lokale Verbindung wird genutzt: ${reason.de}`,
    es: `Falló la nube, se usa la conexión local: ${reason.es}`,
  }),
};

/** Readable names of the arm modes (widget, action messages). */
export const MODE_NAMES = {
  disarmed: { en: 'Disarmed', fr: 'Désarmée', de: 'Unscharf', es: 'Desarmada' },
  armed_p1: { en: 'Armed P1', fr: 'Armée P1', de: 'Scharf P1', es: 'Armada P1' },
  armed_p2: { en: 'Armed P2', fr: 'Armée P2', de: 'Scharf P2', es: 'Armada P2' },
  armed_p1_p2: { en: 'Armed P1+P2', fr: 'Armée P1+P2', de: 'Scharf P1+P2', es: 'Armada P1+P2' },
  armed_total: {
    en: 'Armed (total)',
    fr: 'Armée (totale)',
    de: 'Scharf (total)',
    es: 'Armada (total)',
  },
};

/** An error whose message is a multi-language object, for the logs and acks. */
export class UserError extends Error {
  constructor(message) {
    super(message.en);
    this.name = 'UserError';
    this.localized = message;
  }
}
