import os

FRIGATES = {
    "F01": "F01_CERVEAU — 10 titres + script original",
    "F02": "F02_RESONANCE — voix FR/EN + alignement + mix",
    "F03": "F03_FULGUR — storyboard et frames three.js sur GPU",
    "F04": "F04_MACHINA — captions, QA, livraison",
}

APP_BY_FRIGATE = {
    "F01": "roblox-f01",
    "F02": "roblox-f02",
    "F03": "roblox-f03",
    "F04": "roblox-f04",
}

FN_BY_FRIGATE = {
    "F01": "f01_story",
    "F02": "f02_voice",
    "F03": "f03_render",
    "F04": "f04_deliver",
}

COMMANDS = {
    "/start": "présentation",
    "/aide": "liste des commandes",
    "/run": "lancer une frégate : /run F01 <règle> | /run F02 | F03 | F04",
    "/gate": "présenter les livrables à valider",
    "/oui": "valider le gate courant",
    "/non": "refuser le gate courant",
    "/statut": "état courant",
    "/budget": "coût Modal cumulé",
    "/seuil": "seuil d'alerte : /seuil N (0 désactive)",
    "/abort": "arrêter le job courant",
    "/deploy": "redéployer la flotte",
    "/langue": "obligatoire avant chaque F01 : /langue en | fr | de",
}

LANGUAGES = ("en", "fr", "de")
LANGUAGE_NAMES = {"en": "English", "fr": "French", "de": "German"}

GATE_AFTER = "F01"
GATE_STORYBOARD = "F03"
STATUS = ("running", "started", "gate_required", "busy", "done", "error")


def parse_run(text):
    parts = text.strip().split()
    if len(parts) < 2 or parts[0].lower() != "/run":
        return None, ""
    key = parts[1].upper()
    if key not in FRIGATES:
        return None, ""
    return key, " ".join(parts[2:]).strip()


def needs_gate(key):
    if key == "F01":
        return False
    if key in ("F02", "F03", "F04"):
        return True
    return False


def help_text():
    lines = ["*ROBLOX STORY FLEET*", ""]
    for cmd, desc in COMMANDS.items():
        lines.append(cmd + " — " + desc)
    lines.append("")
    lines.append("Frégates :")
    for key, desc in FRIGATES.items():
        lines.append("  " + key + " — " + desc)
    lines.append("")
    lines.append("Langues : en, fr, de. La langue est demandée à chaque nouveau F01.")
    lines.append("Rien ne tourne sur ton PC. Tout s'exécute dans Modal. v1.2")
    return "\n".join(lines)
