# F01 Gemini — REFERENCE

## Contrat de sortie

`roblox.story.v1` : `schema_version`, `premise`, `language`, `titles[10]`, `chosen_title`, `rule`, `price_known_by_s`, `hero`, `beats[3-5]`, `twist`, `ending_question`, `narration[]`, `word_count`, `duration_target_s`, `loop_back_to_shot`, `jaw_drop_test`, `gaps[]`, `verdict`, `provider: "gemini_chat"`.

## Langues

`en` = English, `fr` = French, `de` = German. Toute la narration et les captions sont écrites dans cette langue. Le champ `fr_control` reste réservé à la revue humaine.

## Contrôles

- `len(titles) == 10`, sinon `gaps: ["titles_count_<n>"]`.
- `rule` non vide et < 10 mots.
- `price_known_by_s <= 10`.
- `beats` entre 3 et 5, chacun avec `visual`.
- `twist.shown_not_told == true`.
- `ending_question` non vide.
- Aucun 5-gram identique à un échantillon connu ; sinon `gaps`.

## Transfert vers Modal

Le JSON sera envoyé à Telegram via `/script` puis stocké dans le Volume `roblox-stories` sous `story_<sid>.json`. Le `sid` = hash de `premise + langue`. **Commande `/script` à câbler dans le bot.**
