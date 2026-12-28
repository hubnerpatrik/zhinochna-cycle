export const DYNAMIC_MESSAGE_PATTERNS = [
  [/^Backup version (.+) is not supported\.$/, ['Verze zálohy $1 není podporována.', 'Verzia zálohy $1 nie je podporovaná.', 'Версія резервної копії $1 не підтримується.']],
  [/^The profile field “(.+)” is malformed\.$/, ['Pole profilu „$1“ je neplatné.', 'Pole profilu „$1“ je neplatné.', 'Поле профілю «$1» некоректне.']],
  [/^The observation field “(.+)” for “(.+)” is malformed\.$/, ['Pole pozorování „$1“ pro „$2“ je neplatné.', 'Pole pozorovania „$1“ pre „$2“ je neplatné.', 'Поле спостереження «$1» для «$2» некоректне.']],
  [/^The observation for “(.+)” is malformed\.$/, ['Pozorování pro „$1“ je neplatné.', 'Pozorovanie pre „$1“ je neplatné.', 'Спостереження для «$1» некоректне.']],
  [/^The coverline “(.+)” is malformed\.$/, ['Pomocná čára „$1“ je neplatná.', 'Pomocná čiara „$1“ je neplatná.', 'Допоміжна лінія «$1» некоректна.']],
  [/^Invalid cycle summary field: (.+)\.$/, ['Neplatné pole souhrnu cyklu: $1.', 'Neplatné pole súhrnu cyklu: $1.', 'Некоректне поле підсумку циклу: $1.']],
  [/^Map “(.+)” (?:is malformed|has a mismatched ID|has a malformed name|has a malformed profile snapshot|has a malformed profile ownership value)\.$/, ['Mapa „$1“ obsahuje neplatná data.', 'Mapa „$1“ obsahuje neplatné dáta.', 'Карта «$1» містить некоректні дані.']],
  [/^Cycle day (\d+)$/, ['Den cyklu $1', 'Deň cyklu $1', 'День циклу $1']],
  [/^Day (\d+)$/, ['Den $1', 'Deň $1', 'День $1']],
  [/^From (\d{4}-\d{2}-\d{2})$/, ['Od $1', 'Od $1', 'Від $1']],
  [/^From (\S+) · history (\d+\/\d+)(.*)$/, ['Od $1 · historie $2$3', 'Od $1 · história $2$3', 'Від $1 · історія $2$3']],
  [/^History: (\d+\/\d+) completed cycles(.*)\.$/, ['Historie: $1 dokončených cyklů$2.', 'História: $1 dokončených cyklov$2.', 'Історія: $1 завершених циклів$2.']],
  [/^Temperature must be between (.+) °C$/, ['Teplota musí být v rozmezí $1 °C', 'Teplota musí byť v rozmedzí $1 °C', 'Температура має бути в межах $1 °C']],
  [/^Cleared (\d+) days? in this month$/, ['Vymazané dny v tomto měsíci: $1', 'Vymazané dni v tomto mesiaci: $1', 'Очищено днів у цьому місяці: $1']],
  [/^≈ (.+) °C vs usual time$/, ['≈ $1 °C oproti obvyklému času', '≈ $1 °C oproti obvyklému času', '≈ $1 °C порівняно зі звичайним часом']],
  [/^“(.*)” imported ✓$/, ['„$1“ importována ✓', '„$1“ importovaná ✓', '«$1» імпортовано ✓']],
  [/^“(.*)” exported ✓$/, ['„$1“ exportována ✓', '„$1“ exportovaná ✓', '«$1» експортовано ✓']],
  [/^(\d+) days? · (\d+) temps? · (\d+) period days? · (\d+) notes?$/, ['Dny: $1 · teploty: $2 · dny menstruace: $3 · poznámky: $4', 'Dni: $1 · teploty: $2 · dni menštruácie: $3 · poznámky: $4', 'Дні: $1 · температури: $2 · дні менструації: $3 · нотатки: $4']],
  [/^(\d{4}-\d{2}-\d{2}) to (\d{4}-\d{2}-\d{2})$/, ['$1 až $2', '$1 až $2', '$1 — $2']],
  [/^(\S+) \(CD (.+)\)$/, ['$1 (DC $2)', '$1 (DC $2)', '$1 (ДЦ $2)']],
  [/^([\d.]+) °C at ([\d:]+)$/, ['$1 °C v $2', '$1 °C o $2', '$1 °C о $2']],
];
// Day counts such as "1 day" or "5 days": plural forms by Intl.PluralRules category, in [cs, sk, uk] order.
export const DAY_COUNT_FORMS = [
  { one: 'den', few: 'dny', many: 'dne', other: 'dní' },
  { one: 'deň', few: 'dni', many: 'dňa', other: 'dní' },
  { one: 'день', few: 'дні', many: 'днів', other: 'дня' },
];
// "1 recorded day", "5 recorded days": same categories and order as DAY_COUNT_FORMS.
export const RECORDED_DAY_COUNT_FORMS = [
  { one: 'zaznamenaný den', few: 'zaznamenané dny', many: 'zaznamenaného dne', other: 'zaznamenaných dní' },
  { one: 'zaznamenaný deň', few: 'zaznamenané dni', many: 'zaznamenaného dňa', other: 'zaznamenaných dní' },
  { one: 'записаний день', few: 'записані дні', many: 'записаних днів', other: 'записаного дня' },
];
// "1 map", "4 maps": same categories and order as DAY_COUNT_FORMS.
export const MAP_COUNT_FORMS = [
  { one: 'mapa', few: 'mapy', many: 'mapy', other: 'map' },
  { one: 'mapa', few: 'mapy', many: 'mapy', other: 'máp' },
  { one: 'карта', few: 'карти', many: 'карт', other: 'карти' },
];
export const DYNAMIC_MESSAGE_SUFFIXES = {
  ' · incomplete records': [' · neúplné záznamy', ' · neúplné záznamy', ' · неповні записи'],
  ' · missing or conflicting records': [' · chybějící nebo rozporné záznamy', ' · chýbajúce alebo rozporné záznamy', ' · відсутні або суперечливі записи'],
  ' (cycle day)': [' (den cyklu)', ' (deň cyklu)', ' (день циклу)'],
  ' (days)': [' (dny)', ' (dni)', ' (дні)'],
};
