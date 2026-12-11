/**
 * Every visible word, in Portuguese (the default) and English. Components never
 * hold a literal label: they read `DICTIONARY[lang]`. Dates and times follow the
 * language through src/lib/time.ts.
 */
import type { FeedColumnId, MatchStatus, ResultLetter, TvCountry } from "../model.js";

export type Lang = "pt" | "en";

/** The About page's tabs, as the `?tab=` search param names them (also in src/lib/aboutTabs.ts). */
type SettingsTabKey = "display" | "teams" | "rounds";
type AboutTabKey = "about" | "whats-new" | "known-issues" | "submit-bug";

export const DEFAULT_LANG: Lang = "pt";

/** Where the choice is remembered between visits. */
const STORAGE_KEY = "footdash-lang";

export type Dictionary = {
  htmlLang: string;
  loading: string;
  loadFailed: string;
  loadFailedHint: string;
  zoom: string;
  zoomReset: string;
  langGroup: string;
  colPosition: string;
  colPlayed: string;
  colPoints: string;
  colForm: string;
  colWon: string;
  colDrawn: string;
  colLost: string;
  colGoalsFor: string;
  colGoalsAgainst: string;
  colGoalDiff: string;
  /** The card header button that opens the full table and leaders. */
  expand: string;
  closeDialog: string;
  /** The expand popup's tabs. */
  tabTable: string;
  tabPlayers: string;
  tabMatches: string;
  goals: string;
  assists: string;
  /** The unabbreviated heading, shown when the leaders column is wide enough. */
  assistsLong: string;
  form: Record<ResultLetter, string>;
  /** The table arrow's label: the position the team held `movement_days` ago. */
  movedUp: (from: number) => string;
  movedDown: (from: number) => string;
  calendar: (before: number, after: number) => string;
  today: string;
  now: string;
  noMatches: string;
  matchCount: (n: number) => string;
  /** Short label that replaces the score or kick-off for a match that is off. */
  statusShort: Record<"POSTPONED" | "CANCELLED", string>;
  statusLong: Record<MatchStatus, string>;
  /** "Verificado às 00:02": the footer's one line. */
  checkedAt: (time: string) => string;
  /** The footer's live-scores item: while checking, when done, and when it failed. */
  liveChecking: string;
  liveCheckedAt: (time: string) => string;
  liveUnavailable: string;
  /** What a live match's minute column says during a pause. */
  livePause: Record<"half-time" | "extra-time-break" | "shoot-out", string>;
  /** The live minute's tooltip, e.g. "Ao vivo · 67'". */
  liveAt: (minute: string) => string;
  /** The header warning; `when` is a formatted date and time. */
  staleWarning: (when: string) => string;
  lateWarning: (when: string) => string;
  moveToSecondary: string;
  moveToMain: string;
  mainFull: (max: number) => string;
  mainLast: string;
  /** Why an overflowed card cannot be moved to main: main shows only `n` columns. */
  mainColumns: (n: number) => string;
  moveLeft: string;
  moveRight: string;
  /** The league card's trophy button: show the country's cups. */
  cups: string;
  /** The same button while the cups show: back to the table. */
  showTable: string;
  /** Label of the cup dropdown. */
  pickCup: string;
  /** A cup with no matches in the snapshot. */
  noCupMatches: string;
  /** Provider phase name to label; a name not listed is shown as given. */
  phaseName: Record<string, string>;
  prevPhase: string;
  nextPhase: string;
  /** Under a table phase that has not started: its first match's day. */
  phaseStarts: (day: string) => string;
  aggregate: string;
  pensShort: string;
  aetShort: string;
  /** A standings group as the provider names it ("Group A"), shown as "Grupo A" in PT. */
  groupLabel: (name: string) => string;
  moreOptions: string;
  dayEarlier: string;
  dayLater: string;
  centerToday: string;
  filterLeague: (name: string) => string;
  /** The filter button of the competition the calendar is filtered to. */
  filterActive: (name: string) => string;
  clearFilter: string;
  clearTeamFilter: string;
  showTeamMatches: (name: string) => string;
  viewGroup: string;
  viewMain: string;
  viewSecondary: string;
  viewNational: string;
  nationalSoon: string;
  /** The feeds view (news, podcasts, videos): rail label, column titles, states. */
  viewFeeds: string;
  feedColumnTitle: (column: FeedColumnId) => string;
  feedsLoading: string;
  feedsUnavailable: string;
  feedsEmptyColumn: string;
  feedsStale: (names: string[]) => string;
  /** A national competition's one-line row: its next match's month, its last winner. */
  nationalNext: (monthYear: string) => string;
  nationalWinner: (teams: string[], year: string) => string;
  /** The expand popup a line opens, named after the competition. */
  nationalLineOpen: (competition: string, status: string) => string;
  /** The divider's action while tables are full: shrink them. */
  moreRoomForMatches: string;
  /** The divider's action while tables are short: restore them. */
  fullTables: string;
  interestGroup: string;
  interestAll: string;
  interestMain: string;
  interestMainSecondary: string;
  /** Added to the interest buttons tooltip while a competition or team filter overrides them. */
  interestOverridden: string;
  /** The chip naming the interest filter while it hides matches. */
  interestChipMain: string;
  interestChipMainSecondary: string;
  clearInterestFilter: string;
  /** Rail toggle: open the goals of every finished match, and its pressed state. */
  goalsShowAll: string;
  goalsHideAll: string;
  /** Tags after a scorer's name. */
  ownGoalTag: string;
  /** Label of the red card mark under a finished match. */
  redCard: string;
  penaltyTag: string;
  /** TV channels: country names, the mark for a rights-map guess, the opened panel. */
  tvCountry: Record<"pt" | TvCountry, string>;
  /** Country names by flag code, for a team's flag in the UEFA tables. */
  countryName: Record<string, string>;
  /** A national youth side in settings, beside the senior one: "Portugal Sub-21". */
  youthTeamName: (country: string, age: string) => string;
  tvLikely: string;
  tvPanel: string;
  /** The ▶ link on a finished match. */
  watchHighlights: string;
  settings: string;
  /** The footer: the credit line and its two links. */
  creditLine: string;
  aboutLink: string;
  bugLink: string;
  /** The About page: tab names, and the heading shown on each tab. */
  aboutTabs: Record<AboutTabKey, string>;
  aboutHeadings: Record<AboutTabKey, string>;
  aboutTabsLabel: string;
  teamsSection: string;
  roundsSection: string;
  roundsHint: string;
  /** The settings page: tab names and the tab bar's label. */
  settingsTabs: Record<SettingsTabKey, string>;
  settingsTabsLabel: string;
  /** Headings of the cup rounds groups that are not a country. */
  groupUefa: string;
  groupConmebol: string;
  groupOther: string;
  groupNational: string;
  /** Cup rounds: the labels of the two selects and their "off" option. */
  roundSecondaryFrom: string;
  roundMainFrom: string;
  roundOff: string;
  /** The Display tab: its three cards, and the stepper buttons ("Fewer"/"More" + the setting). */
  groupAppearance: string;
  groupLayout: string;
  groupLive: string;
  zoomHint: string;
  calendarDaysHint: string;
  needsLiveScores: string;
  stepFewer: string;
  stepMore: string;
  topColumns: string;
  topColumnsHint: string;
  calendarDays: string;
  clubColours: string;
  clubColoursHint: string;
  goalScores: string;
  goalScoresHint: string;
  theme: string;
  themeLight: string;
  themeDark: string;
  themeDim: string;
  themeBlue: string;
  themeSand: string;
  liveScores: string;
  liveScoresHint: string;
  liveTables: string;
  liveTablesHint: string;
  /** A table row's dot while that team is playing. */
  liveNow: string;
  tierMain: string;
  tierSecondary: string;
  tierNone: string;
  tierGroup: (team: string) => string;
  clubsHeading: string;
  pickedMainRow: string;
  pickedSecondaryRow: string;
  noneYet: string;
  addTeam: string;
  browseByLeague: string;
  teamMoveToMain: string;
  teamMoveToSecondary: string;
  teamRemove: string;
  customised: string;
  confirmReset: string;
  confirmResetYes: string;
  cancel: string;
  /** A picked team's chip: its name and tier, for screen readers. */
  teamChip: (team: string, tier: string) => string;
  back: string;
  resetDefaults: string;
  otherTeams: string;
  nationalTeams: string;
  youthNationalTeams: string;
  noTeamsFound: string;
  mainCount: (n: number) => string;
  secondaryCount: (n: number) => string;
  goalsCount: (n: number) => string;
  assistsCount: (n: number) => string;
  /** Beside a collapsed day of What's new: how many changes it holds. */
  changesCount: (n: number) => string;
  /** Hover text of a goal row under a finished match; names are full. */
  goalTip: (goal: GoalTipParts) => string;
  /** Hover text of a red card row: the full name, the player's team and the bare minute. */
  redCardTip: (player: string, team: string, minute: string) => string;
};

/** What a goal row's hover text says. `minute` is bare, e.g. "7" or "45+1". */
export type GoalTipParts = {
  team: string;
  score: string;
  minute: string;
  scorer: string;
  assist: string | undefined;
  ownGoal: boolean;
  penalty: boolean;
};

function ptGoalTip(goal: GoalTipParts): string {
  let by = `marcado por ${goal.scorer}`;
  if (goal.ownGoal) {
    by = `autogolo de ${goal.scorer}`;
  } else if (goal.penalty) {
    by = `marcado de penálti por ${goal.scorer}`;
  }
  const assist = goal.assist === undefined ? "" : `, assistência de ${goal.assist}`;
  return `Golo: ${goal.team} (${goal.score}), minuto ${goal.minute}, ${by}${assist}`;
}

function enGoalTip(goal: GoalTipParts): string {
  let by = `scored by ${goal.scorer}`;
  if (goal.ownGoal) {
    by = `own goal by ${goal.scorer}`;
  } else if (goal.penalty) {
    by = `penalty scored by ${goal.scorer}`;
  }
  const assist = goal.assist === undefined ? "" : `, assisted by ${goal.assist}`;
  return `Goal for ${goal.team} (${goal.score}), minute ${goal.minute}, ${by}${assist}`;
}

export const DICTIONARY: Record<Lang, Dictionary> = {
  pt: {
    htmlLang: "pt-PT",
    loading: "A carregar…",
    loadFailed: "Não foi possível carregar os dados.",
    loadFailedHint: "Corre pnpm pull-data (ou pnpm ingest) para gerar public/data/dashboard.json.",
    zoom: "Tamanho do texto",
    zoomReset: "Repor tamanho",
    langGroup: "Idioma",
    colPosition: "#",
    colPlayed: "J",
    colPoints: "Pts",
    colForm: "Forma",
    colWon: "V",
    colDrawn: "E",
    colLost: "D",
    colGoalsFor: "GM",
    colGoalsAgainst: "GS",
    colGoalDiff: "DG",
    expand: "Expandir",
    closeDialog: "Fechar",
    tabTable: "Classificação",
    tabPlayers: "Jogadores",
    tabMatches: "Jogos",
    goals: "Golos",
    assists: "Assist.",
    assistsLong: "Assistências",
    form: { W: "V", D: "E", L: "D" },
    movedUp: (from) => `Subiu da posição ${from}`,
    movedDown: (from) => `Desceu da posição ${from}`,
    calendar: (before, after) => `Calendário, últimos ${before} e próximos ${after} dias`,
    today: "hoje",
    now: "agora",
    noMatches: "sem jogos",
    matchCount: (n) => (n === 1 ? "1 jogo" : `${n} jogos`),
    statusShort: { POSTPONED: "ADI", CANCELLED: "ANU" },
    statusLong: {
      SCHEDULED: "Agendado",
      LIVE: "agora",
      FINISHED: "Terminado",
      POSTPONED: "Adiado",
      CANCELLED: "Cancelado",
    },
    checkedAt: (time) => `Verificado às ${time}`,
    liveChecking: "A verificar resultados ao vivo…",
    liveCheckedAt: (time) => `Ao vivo: ${time}`,
    liveUnavailable: "Resultados ao vivo indisponíveis",
    livePause: { "half-time": "Int.", "extra-time-break": "Prol.", "shoot-out": "Pen." },
    liveAt: (minute) => `Ao vivo · ${minute}`,
    staleWarning: (when) => `Dados de ${when} · sem atualizar`,
    lateWarning: (when) => `Dados de ${when} · em atraso`,
    dayEarlier: "Dia anterior",
    dayLater: "Dia seguinte",
    centerToday: "Centrar no dia de hoje",
    moveToSecondary: "Passar para a secundária",
    moveToMain: "Passar para a principal",
    mainFull: (max) => `A principal já tem ${max} ligas`,
    mainLast: "A principal precisa de pelo menos 1 liga",
    mainColumns: (n) => `A principal mostra ${n} colunas — muda em Definições`,
    moveLeft: "Mover para a esquerda",
    moveRight: "Mover para a direita",
    cups: "Taças",
    showTable: "Ver tabela",
    pickCup: "Escolher taça",
    noCupMatches: "Sem jogos desta edição",
    phaseName: {
      "First Stage": "1.ª fase",
      "Second Stage": "2.ª fase",
      "Third Stage": "3.ª fase",
      Group: "Fase de grupos",
      "League Phase": "Fase de liga",
      "Knockout Round Playoffs": "Play-off",
      "Rd of 16": "Oitavos de final",
      "Round of 16": "Oitavos de final",
      "Preliminary Round": "Eliminatória preliminar",
      "Qualifying Round": "Qualificação",
      "Qualifying First Round": "1.ª pré-eliminatória",
      "Qualifying Second Round": "2.ª pré-eliminatória",
      "Qualifying Third Round": "3.ª pré-eliminatória",
      "Qualifying Playoff Round": "Play-off de acesso",
      "First Round": "1.ª eliminatória",
      "Second Round": "2.ª eliminatória",
      "Third Round": "3.ª eliminatória",
      "Fourth Round": "4.ª eliminatória",
      "Fifth Round": "5.ª eliminatória",
      "Sixth Round": "6.ª eliminatória",
      "Seventh Round": "7.ª eliminatória",
      "Eighth Round": "8.ª eliminatória",
      "1st Round": "1.ª eliminatória",
      "2nd Round": "2.ª eliminatória",
      "3rd Round": "3.ª eliminatória",
      "4th Round": "4.ª eliminatória",
      "5th Round": "5.ª eliminatória",
      "Round of 32": "16 avos de final",
      "Round of 64": "32 avos de final",
      Quarterfinals: "Quartos de final",
      Semifinals: "Meias-finais",
      Final: "Final",
      "First Preliminary Round": "1.ª eliminatória preliminar",
      "Second Preliminary Round": "2.ª eliminatória preliminar",
      "Round 2": "2.ª eliminatória",
      "3rd-Place Match": "Jogo do 3.º lugar",
      "Bronze Final": "Jogo do 3.º lugar",
      "Bronze Medal Match": "Jogo da medalha de bronze",
      "Gold Medal Match": "Final",
      "Promotion/Relegation Playoffs": "Play-off de subida/descida",
      "Playoff Semifinals": "Meias-finais do play-off",
      "Playoff - Semifinals": "Meias-finais do play-off",
      "Playoff Final": "Final do play-off",
      "Playoff Finals": "Final do play-off",
      "Playoff - Final": "Final do play-off",
      "U-20 World Cup Playoff": "Play-off do Mundial Sub-20",
    },
    prevPhase: "Fase anterior",
    phaseStarts: (day) => `Os jogos começam a ${day}`,
    nextPhase: "Fase seguinte",
    aggregate: "Agregado",
    pensShort: "g.p.",
    aetShort: "a.p.",
    groupLabel: (name) => name.replace(/^Group\s+/, "Grupo "),
    moreOptions: "Mais opções",
    filterLeague: (name) => `Mostrar só os jogos de ${name}`,
    filterActive: (name) =>
      `A mostrar só os jogos de ${name}; clique para mostrar todas as competições`,
    clearFilter: "Mostrar os jogos de todas as competições",
    clearTeamFilter: "Limpar filtro da equipa",
    showTeamMatches: (name) => `Mostrar só os jogos de ${name}`,
    viewGroup: "Vista das classificações",
    viewMain: "Clubes (principal)",
    viewSecondary: "Clubes (secundária)",
    viewNational: "Seleções",
    nationalSoon: "Seleções: em breve",
    viewFeeds: "Notícias, podcasts e vídeos",
    feedColumnTitle: (column) =>
      column === "pt-news"
        ? "Imprensa portuguesa"
        : column === "en-news"
          ? "Imprensa britânica"
          : column === "podcasts"
            ? "Podcasts"
            : "YouTube",
    feedsLoading: "A carregar notícias…",
    feedsUnavailable: "Notícias indisponíveis.",
    feedsEmptyColumn: "Nada para mostrar.",
    feedsStale: (names) => `Sem atualização: ${names.join(", ")}`,
    nationalNext: (monthYear) => `Próximo jogo: ${monthYear}`,
    nationalWinner: (teams, year) =>
      `${teams.length > 1 ? "Vencedores" : "Vencedor"}: ${teams.join(", ")} (${year})`,
    nationalLineOpen: (competition, status) => `${competition}, ${status}: abrir`,
    moreRoomForMatches: "Mais espaço para os jogos",
    fullTables: "Classificações completas",
    interestGroup: "Filtrar jogos por interesse",
    interestAll: "Todos",
    interestMain: "Principais",
    interestMainSecondary: "Principais + secundárias",
    interestOverridden: "em pausa: filtro de competição ou equipa ativo",
    interestChipMain: "Jogos principais",
    interestChipMainSecondary: "Jogos principais e secundários",
    clearInterestFilter: "Mostrar todos os jogos",
    goalsShowAll: "Mostrar golos de todos os jogos",
    goalsHideAll: "Esconder golos",
    ownGoalTag: "(a.g.)",
    redCard: "Cartão vermelho",
    penaltyTag: "(g.p.)",
    tvCountry: { pt: "Portugal", gb: "Reino Unido", es: "Espanha", us: "EUA" },
    youthTeamName: (country, age) => `${country} Sub-${age}`,
    countryName: {
      pt: "Portugal",
      "gb-eng": "Inglaterra",
      gb: "Reino Unido",
      us: "EUA",
      "gb-sct": "Escócia",
      es: "Espanha",
      it: "Itália",
      de: "Alemanha",
      fr: "França",
      nl: "Países Baixos",
      br: "Brasil",
      be: "Bélgica",
      tr: "Turquia",
      gr: "Grécia",
      at: "Áustria",
      ch: "Suíça",
      eu: "Europa",
      conmebol: "América do Sul",
      ua: "Ucrânia",
      no: "Noruega",
      az: "Azerbaijão",
      cz: "Chéquia",
      sk: "Eslováquia",
      hu: "Hungria",
      hr: "Croácia",
      bg: "Bulgária",
      cy: "Chipre",
      si: "Eslovénia",
      pl: "Polónia",
      il: "Israel",
      am: "Arménia",
      dk: "Dinamarca",
      se: "Suécia",
      ro: "Roménia",
      rs: "Sérvia",
      lv: "Letónia",
      ba: "Bósnia e Herzegovina",
      gi: "Gibraltar",
      al: "Albânia",
      kz: "Cazaquistão",
      ge: "Geórgia",
      fi: "Finlândia",
      ad: "Andorra",
      lt: "Lituânia",
      ie: "Irlanda",
      is: "Islândia",
      "gb-wls": "País de Gales",
      "gb-nir": "Irlanda do Norte",
      md: "Moldávia",
      me: "Montenegro",
      mk: "Macedónia do Norte",
      xk: "Kosovo",
      by: "Bielorrússia",
      lu: "Luxemburgo",
      mt: "Malta",
      fo: "Ilhas Faroé",
      ee: "Estónia",
      sm: "São Marinho",
      li: "Listenstaine",
      ru: "Rússia",
      ar: "Argentina",
      bo: "Bolívia",
      cl: "Chile",
      co: "Colômbia",
      ec: "Equador",
      py: "Paraguai",
      pe: "Peru",
      uy: "Uruguai",
      ve: "Venezuela",
      au: "Austrália",
      bh: "Barém",
      cn: "China",
      ck: "Ilhas Cook",
      cr: "Costa Rica",
      do: "República Dominicana",
      hn: "Honduras",
      id: "Indonésia",
      in: "Índia",
      ir: "Irão",
      iq: "Iraque",
      jo: "Jordânia",
      jp: "Japão",
      kg: "Quirguistão",
      kr: "Coreia do Sul",
      sa: "Arábia Saudita",
      kw: "Koweit",
      lb: "Líbano",
      my: "Malásia",
      nz: "Nova Zelândia",
      ps: "Palestina",
      qa: "Catar",
      sg: "Singapura",
      sr: "Suriname",
      sz: "Essuatíni",
      sy: "Síria",
      pf: "Taiti",
      tw: "Taipé Chinesa",
      ae: "Emirados Árabes Unidos",
      uz: "Usbequistão",
      vn: "Vietname",
      ye: "Iémen",
      mx: "México",
      ca: "Canadá",
      jm: "Jamaica",
      pa: "Panamá",
      ht: "Haiti",
      cw: "Curaçau",
      ma: "Marrocos",
      sn: "Senegal",
      ci: "Costa do Marfim",
      ng: "Nigéria",
      eg: "Egito",
      dz: "Argélia",
      tn: "Tunísia",
      cm: "Camarões",
      gh: "Gana",
      ml: "Mali",
      za: "África do Sul",
      bf: "Burquina Faso",
      cd: "RD Congo",
      cv: "Cabo Verde",
      gn: "Guiné",
      ga: "Gabão",
      zm: "Zâmbia",
      ao: "Angola",
      mz: "Moçambique",
      bj: "Benim",
      sd: "Sudão",
      ug: "Uganda",
      tz: "Tanzânia",
      ke: "Quénia",
      zw: "Zimbabué",
      bw: "Botsuana",
      km: "Comores",
      gq: "Guiné Equatorial",
      mr: "Mauritânia",
      gm: "Gâmbia",
      om: "Omã",
      kp: "Coreia do Norte",
      tj: "Tajiquistão",
      th: "Tailândia",
      sv: "El Salvador",
      gt: "Guatemala",
      gp: "Guadalupe",
      tt: "Trindade e Tobago",
      dj: "Djibuti",
      et: "Etiópia",
      sl: "Serra Leoa",
      gw: "Guiné-Bissau",
      tg: "Togo",
      ss: "Sudão do Sul",
      rw: "Ruanda",
      ls: "Lesoto",
      ly: "Líbia",
      mu: "Maurícia",
      cg: "Congo",
      er: "Eritreia",
      ne: "Níger",
      bi: "Burundi",
      sc: "Seicheles",
      so: "Somália",
      lr: "Libéria",
      mw: "Malawi",
      na: "Namíbia",
      st: "São Tomé e Príncipe",
      mg: "Madagáscar",
      td: "Chade",
      cf: "República Centro-Africana",
      bm: "Bermudas",
      ni: "Nicarágua",
      dm: "Dominica",
      vg: "Ilhas Virgens Britânicas",
      bb: "Barbados",
      aw: "Aruba",
      ms: "Monserrate",
      bz: "Belize",
      ky: "Ilhas Caimão",
      gd: "Granada",
      bs: "Baamas",
      vc: "São Vicente e Granadinas",
      ai: "Anguila",
      ag: "Antígua e Barbuda",
      cu: "Cuba",
      pr: "Porto Rico",
      lc: "Santa Lúcia",
      kn: "São Cristóvão e Neves",
      gy: "Guiana",
      nc: "Nova Caledónia",
      sb: "Ilhas Salomão",
      vu: "Vanuatu",
      pg: "Papua-Nova Guiné",
      ws: "Samoa",
      as: "Samoa Americana",
      to: "Tonga",
      fj: "Fiji",
    },
    tvLikely: "provável",
    tvPanel: "Canais de televisão",
    watchHighlights: "Ver resumo",
    settings: "Definições",
    creditLine:
      "Desenvolvido por Cláudio Alegria, 2026, em colaboração com o Anthropic Claude Code.",
    aboutLink: "Sobre",
    bugLink: "Reportar erro",
    aboutTabs: {
      about: "Sobre",
      "whats-new": "Novidades",
      "known-issues": "Problemas conhecidos",
      "submit-bug": "Reportar um erro",
    },
    aboutHeadings: {
      about: "Sobre este projeto",
      "whats-new": "Novidades",
      "known-issues": "Problemas conhecidos e limitações",
      "submit-bug": "Reportar um erro",
    },
    aboutTabsLabel: "Sobre",
    teamsSection: "Equipas",
    roundsSection: "Fases das taças",
    roundsHint:
      "A partir de que fase os jogos de uma taça contam como principais ou secundários, joguem quem jogarem",
    settingsTabs: { display: "Ecrã", teams: "Equipas", rounds: "Fases das taças" },
    settingsTabsLabel: "Secções das definições",
    groupUefa: "UEFA",
    groupConmebol: "CONMEBOL",
    groupOther: "Outras",
    groupNational: "Seleções",
    roundSecondaryFrom: "Secundário a partir de",
    roundMainFrom: "Principal a partir de",
    roundOff: "desligado",
    groupAppearance: "Aspeto",
    groupLayout: "Disposição",
    groupLive: "Ao vivo",
    zoomHint: "Clica na percentagem para voltar a 100%",
    calendarDaysHint: "Quantos dias o calendário mostra de uma vez",
    needsLiveScores: "Precisa dos resultados ao vivo",
    stepFewer: "Menos",
    stepMore: "Mais",
    topColumns: "Colunas de tabelas",
    topColumnsHint: "O que não couber na principal passa para a secundária.",
    calendarDays: "Dias no calendário",
    clubColours: "Cores dos clubes",
    clubColoursHint: "Mostrar as cores dos clubes nas tabelas, golos e assistências e calendário",
    goalScores: "Resultado a cada golo",
    goalScoresHint: "Mostrar o resultado depois de cada golo nos jogos do calendário, ex. (2-1)",
    theme: "Tema",
    themeLight: "Claro",
    themeDark: "Escuro",
    themeDim: "Escuro suave",
    themeBlue: "Azul claro",
    themeSand: "Areia",
    liveScores: "Resultados ao vivo",
    liveScoresHint:
      "Consultar a ESPN para os resultados dos jogos a decorrer quando abres a página",
    liveTables: "Tabelas ao vivo",
    liveTablesHint: "Somar os resultados dos jogos a decorrer às tabelas",
    liveNow: "A jogar agora",
    tierMain: "Principal",
    tierSecondary: "Secundária",
    tierNone: "Nenhuma",
    tierGroup: (team) => `Interesse em ${team}`,
    clubsHeading: "Clubes",
    pickedMainRow: "Principais",
    pickedSecondaryRow: "Secundárias",
    noneYet: "Nenhuma ainda",
    addTeam: "Adicionar equipa",
    browseByLeague: "Ver por liga",
    teamMoveToMain: "Passar a principal",
    teamMoveToSecondary: "Passar a secundária",
    teamRemove: "Remover",
    customised: "Personalizado",
    confirmReset: "Repor predefinições?",
    confirmResetYes: "Repor",
    cancel: "Cancelar",
    teamChip: (team, tier) => `${team}, ${tier}`,
    back: "Voltar",
    resetDefaults: "Repor predefinições",
    otherTeams: "Outras",
    nationalTeams: "Seleções",
    youthNationalTeams: "Seleções jovens",
    noTeamsFound: "Nenhuma equipa encontrada.",
    mainCount: (n) => (n === 1 ? "1 principal" : `${n} principais`),
    secondaryCount: (n) => (n === 1 ? "1 secundária" : `${n} secundárias`),
    goalsCount: (n) => (n === 1 ? "1 golo" : `${n} golos`),
    assistsCount: (n) => (n === 1 ? "1 assistência" : `${n} assistências`),
    changesCount: (n) => (n === 1 ? "1 novidade" : `${n} novidades`),
    goalTip: ptGoalTip,
    redCardTip: (player, team, minute) => `Cartão vermelho: ${player} (${team}), minuto ${minute}`,
  },
  en: {
    htmlLang: "en",
    loading: "Loading…",
    loadFailed: "Could not load the data.",
    loadFailedHint: "Run pnpm pull-data (or pnpm ingest) to generate public/data/dashboard.json.",
    zoom: "Text size",
    zoomReset: "Reset size",
    langGroup: "Language",
    colPosition: "#",
    colPlayed: "P",
    colPoints: "Pts",
    colForm: "Form",
    colWon: "W",
    colDrawn: "D",
    colLost: "L",
    colGoalsFor: "GF",
    colGoalsAgainst: "GA",
    colGoalDiff: "GD",
    expand: "Expand",
    closeDialog: "Close",
    tabTable: "Table",
    tabPlayers: "Players",
    tabMatches: "Matches",
    goals: "Goals",
    assists: "Assists",
    assistsLong: "Assists",
    form: { W: "W", D: "D", L: "L" },
    movedUp: (from) => `Up from position ${from}`,
    movedDown: (from) => `Down from position ${from}`,
    calendar: (before, after) => `Calendar, last ${before} and next ${after} days`,
    today: "today",
    now: "now",
    noMatches: "no matches",
    matchCount: (n) => (n === 1 ? "1 match" : `${n} matches`),
    statusShort: { POSTPONED: "PPD", CANCELLED: "CXL" },
    statusLong: {
      SCHEDULED: "Scheduled",
      LIVE: "now",
      FINISHED: "Finished",
      POSTPONED: "Postponed",
      CANCELLED: "Cancelled",
    },
    checkedAt: (time) => `Checked ${time}`,
    liveChecking: "Checking live scores…",
    liveCheckedAt: (time) => `Live ${time}`,
    liveUnavailable: "Live scores unavailable",
    livePause: { "half-time": "HT", "extra-time-break": "ET", "shoot-out": "Pens" },
    liveAt: (minute) => `Live · ${minute}`,
    staleWarning: (when) => `Data from ${when} · update failed`,
    lateWarning: (when) => `Data from ${when} · check overdue`,
    dayEarlier: "Earlier day",
    dayLater: "Later day",
    centerToday: "Centre on today",
    moveToSecondary: "Move to secondary",
    moveToMain: "Move to main",
    mainFull: (max) => `Main already has ${max} leagues`,
    mainLast: "Main needs at least 1 league",
    mainColumns: (n) => `Main shows ${n} columns — change it in Settings`,
    moveLeft: "Move left",
    moveRight: "Move right",
    cups: "Cups",
    showTable: "Show table",
    pickCup: "Choose cup",
    noCupMatches: "No matches in this edition yet",
    phaseName: {
      "First Stage": "First stage",
      "Second Stage": "Second stage",
      "Third Stage": "Third stage",
      Group: "Group stage",
      "League Phase": "League phase",
      "Knockout Round Playoffs": "Play-offs",
      "Rd of 16": "Round of 16",
      "Round of 16": "Round of 16",
      "Preliminary Round": "Preliminary round",
      "Qualifying Round": "Qualifying round",
      "Qualifying First Round": "1st qualifying round",
      "Qualifying Second Round": "2nd qualifying round",
      "Qualifying Third Round": "3rd qualifying round",
      "Qualifying Playoff Round": "Play-off round",
      "First Round": "First round",
      "Second Round": "Second round",
      "Third Round": "Third round",
      "Fourth Round": "Fourth round",
      "Fifth Round": "Fifth round",
      "Sixth Round": "Sixth round",
      "Seventh Round": "Seventh round",
      "Eighth Round": "Eighth round",
      "1st Round": "1st round",
      "2nd Round": "2nd round",
      "3rd Round": "3rd round",
      "4th Round": "4th round",
      "5th Round": "5th round",
      "Round of 32": "Round of 32",
      "Round of 64": "Round of 64",
      Quarterfinals: "Quarter-finals",
      Semifinals: "Semi-finals",
      Final: "Final",
      "First Preliminary Round": "1st preliminary round",
      "Second Preliminary Round": "2nd preliminary round",
      "Round 2": "Second round",
      "3rd-Place Match": "Third-place match",
      "Bronze Final": "Third-place match",
      "Bronze Medal Match": "Bronze medal match",
      "Gold Medal Match": "Final",
      "Promotion/Relegation Playoffs": "Promotion/relegation play-offs",
      "Playoff Semifinals": "Play-off semi-finals",
      "Playoff - Semifinals": "Play-off semi-finals",
      "Playoff Final": "Play-off final",
      "Playoff Finals": "Play-off final",
      "Playoff - Final": "Play-off final",
      "U-20 World Cup Playoff": "U20 World Cup play-off",
    },
    prevPhase: "Previous phase",
    phaseStarts: (day) => `Matches start ${day}`,
    nextPhase: "Next phase",
    aggregate: "Aggregate",
    pensShort: "pens",
    aetShort: "aet",
    groupLabel: (name) => name,
    moreOptions: "More options",
    filterLeague: (name) => `Show only ${name} matches`,
    filterActive: (name) => `Showing only ${name} matches; click to show every competition`,
    clearFilter: "Show matches from all competitions",
    clearTeamFilter: "Clear team filter",
    showTeamMatches: (name) => `Show only ${name} matches`,
    viewGroup: "Tables view",
    viewMain: "Clubs (main)",
    viewSecondary: "Clubs (secondary)",
    viewNational: "National teams",
    nationalSoon: "National teams: coming soon",
    viewFeeds: "News, podcasts and videos",
    feedColumnTitle: (column) =>
      column === "pt-news"
        ? "Portuguese press"
        : column === "en-news"
          ? "British press"
          : column === "podcasts"
            ? "Podcasts"
            : "YouTube",
    feedsLoading: "Loading news…",
    feedsUnavailable: "News not available.",
    feedsEmptyColumn: "Nothing to show.",
    feedsStale: (names) => `Not updating: ${names.join(", ")}`,
    nationalNext: (monthYear) => `Next match: ${monthYear}`,
    nationalWinner: (teams, year) =>
      `${teams.length > 1 ? "Winners" : "Winner"}: ${teams.join(", ")} (${year})`,
    nationalLineOpen: (competition, status) => `${competition}, ${status}: open`,
    moreRoomForMatches: "More room for matches",
    fullTables: "Full tables",
    interestGroup: "Filter matches by interest",
    interestAll: "All",
    interestMain: "Main",
    interestMainSecondary: "Main + secondary",
    interestOverridden: "paused: a competition or team filter is on",
    interestChipMain: "Main matches",
    interestChipMainSecondary: "Main and secondary matches",
    clearInterestFilter: "Show all matches",
    goalsShowAll: "Show goals for all matches",
    goalsHideAll: "Hide goals",
    ownGoalTag: "(o.g.)",
    redCard: "Red card",
    penaltyTag: "(pen.)",
    tvCountry: { pt: "Portugal", gb: "UK", es: "Spain", us: "US" },
    youthTeamName: (country, age) => `${country} U${age}`,
    countryName: {
      pt: "Portugal",
      "gb-eng": "England",
      gb: "United Kingdom",
      us: "USA",
      "gb-sct": "Scotland",
      es: "Spain",
      it: "Italy",
      de: "Germany",
      fr: "France",
      nl: "Netherlands",
      br: "Brazil",
      be: "Belgium",
      tr: "Turkey",
      gr: "Greece",
      at: "Austria",
      ch: "Switzerland",
      eu: "Europe",
      conmebol: "South America",
      ua: "Ukraine",
      no: "Norway",
      az: "Azerbaijan",
      cz: "Czechia",
      sk: "Slovakia",
      hu: "Hungary",
      hr: "Croatia",
      bg: "Bulgaria",
      cy: "Cyprus",
      si: "Slovenia",
      pl: "Poland",
      il: "Israel",
      am: "Armenia",
      dk: "Denmark",
      se: "Sweden",
      ro: "Romania",
      rs: "Serbia",
      lv: "Latvia",
      ba: "Bosnia and Herzegovina",
      gi: "Gibraltar",
      al: "Albania",
      kz: "Kazakhstan",
      ge: "Georgia",
      fi: "Finland",
      ad: "Andorra",
      lt: "Lithuania",
      ie: "Ireland",
      is: "Iceland",
      "gb-wls": "Wales",
      "gb-nir": "Northern Ireland",
      md: "Moldova",
      me: "Montenegro",
      mk: "North Macedonia",
      xk: "Kosovo",
      by: "Belarus",
      lu: "Luxembourg",
      mt: "Malta",
      fo: "Faroe Islands",
      ee: "Estonia",
      sm: "San Marino",
      li: "Liechtenstein",
      ru: "Russia",
      ar: "Argentina",
      bo: "Bolivia",
      cl: "Chile",
      co: "Colombia",
      ec: "Ecuador",
      py: "Paraguay",
      pe: "Peru",
      uy: "Uruguay",
      ve: "Venezuela",
      au: "Australia",
      bh: "Bahrain",
      cn: "China",
      ck: "Cook Islands",
      cr: "Costa Rica",
      do: "Dominican Republic",
      hn: "Honduras",
      id: "Indonesia",
      in: "India",
      ir: "Iran",
      iq: "Iraq",
      jo: "Jordan",
      jp: "Japan",
      kg: "Kyrgyzstan",
      kr: "South Korea",
      sa: "Saudi Arabia",
      kw: "Kuwait",
      lb: "Lebanon",
      my: "Malaysia",
      nz: "New Zealand",
      ps: "Palestine",
      qa: "Qatar",
      sg: "Singapore",
      sr: "Suriname",
      sz: "Eswatini",
      sy: "Syria",
      pf: "Tahiti",
      tw: "Chinese Taipei",
      ae: "United Arab Emirates",
      uz: "Uzbekistan",
      vn: "Vietnam",
      ye: "Yemen",
      mx: "Mexico",
      ca: "Canada",
      jm: "Jamaica",
      pa: "Panama",
      ht: "Haiti",
      cw: "Curaçao",
      ma: "Morocco",
      sn: "Senegal",
      ci: "Ivory Coast",
      ng: "Nigeria",
      eg: "Egypt",
      dz: "Algeria",
      tn: "Tunisia",
      cm: "Cameroon",
      gh: "Ghana",
      ml: "Mali",
      za: "South Africa",
      bf: "Burkina Faso",
      cd: "DR Congo",
      cv: "Cape Verde",
      gn: "Guinea",
      ga: "Gabon",
      zm: "Zambia",
      ao: "Angola",
      mz: "Mozambique",
      bj: "Benin",
      sd: "Sudan",
      ug: "Uganda",
      tz: "Tanzania",
      ke: "Kenya",
      zw: "Zimbabwe",
      bw: "Botswana",
      km: "Comoros",
      gq: "Equatorial Guinea",
      mr: "Mauritania",
      gm: "Gambia",
      om: "Oman",
      kp: "North Korea",
      tj: "Tajikistan",
      th: "Thailand",
      sv: "El Salvador",
      gt: "Guatemala",
      gp: "Guadeloupe",
      tt: "Trinidad and Tobago",
      dj: "Djibouti",
      et: "Ethiopia",
      sl: "Sierra Leone",
      gw: "Guinea-Bissau",
      tg: "Togo",
      ss: "South Sudan",
      rw: "Rwanda",
      ls: "Lesotho",
      ly: "Libya",
      mu: "Mauritius",
      cg: "Congo",
      er: "Eritrea",
      ne: "Niger",
      bi: "Burundi",
      sc: "Seychelles",
      so: "Somalia",
      lr: "Liberia",
      mw: "Malawi",
      na: "Namibia",
      st: "São Tomé and Príncipe",
      mg: "Madagascar",
      td: "Chad",
      cf: "Central African Republic",
      bm: "Bermuda",
      ni: "Nicaragua",
      dm: "Dominica",
      vg: "British Virgin Islands",
      bb: "Barbados",
      aw: "Aruba",
      ms: "Montserrat",
      bz: "Belize",
      ky: "Cayman Islands",
      gd: "Grenada",
      bs: "Bahamas",
      vc: "St Vincent and the Grenadines",
      ai: "Anguilla",
      ag: "Antigua and Barbuda",
      cu: "Cuba",
      pr: "Puerto Rico",
      lc: "St Lucia",
      kn: "St Kitts and Nevis",
      gy: "Guyana",
      nc: "New Caledonia",
      sb: "Solomon Islands",
      vu: "Vanuatu",
      pg: "Papua New Guinea",
      ws: "Samoa",
      as: "American Samoa",
      to: "Tonga",
      fj: "Fiji",
    },
    tvLikely: "likely",
    tvPanel: "TV channels",
    watchHighlights: "Watch highlights",
    settings: "Settings",
    creditLine: "Developed by Cláudio Alegria, 2026, in collaboration with Anthropic Claude Code.",
    aboutLink: "About",
    bugLink: "Report a bug",
    aboutTabs: {
      about: "About",
      "whats-new": "What's new",
      "known-issues": "Known issues",
      "submit-bug": "Submit bug",
    },
    aboutHeadings: {
      about: "About this project",
      "whats-new": "Changelog",
      "known-issues": "Known issues and limitations",
      "submit-bug": "Submit a bug report",
    },
    aboutTabsLabel: "About",
    teamsSection: "Teams",
    roundsSection: "Cup rounds",
    roundsHint: "From which round a cup's matches count as main or secondary, whoever plays",
    settingsTabs: { display: "Display", teams: "Teams", rounds: "Cup rounds" },
    settingsTabsLabel: "Settings sections",
    groupUefa: "UEFA",
    groupConmebol: "CONMEBOL",
    groupOther: "Other",
    groupNational: "National teams",
    roundSecondaryFrom: "Secondary from",
    roundMainFrom: "Main from",
    roundOff: "off",
    groupAppearance: "Appearance",
    groupLayout: "Layout",
    groupLive: "Live",
    zoomHint: "Click the percentage to go back to 100%",
    calendarDaysHint: "How many days the calendar shows at once",
    needsLiveScores: "Needs live scores",
    stepFewer: "Fewer",
    stepMore: "More",
    topColumns: "Table columns",
    topColumnsHint: "Whatever doesn't fit in main moves to secondary.",
    calendarDays: "Calendar days",
    clubColours: "Club colours",
    clubColoursHint: "Show clubs' colours in the tables, goals and assists and calendar",
    goalScores: "Score after each goal",
    goalScoresHint: "Show the score after each goal in the calendar's matches, e.g. (2-1)",
    theme: "Theme",
    themeLight: "Light",
    themeDark: "Dark",
    themeDim: "Dim",
    themeBlue: "Light blue",
    themeSand: "Sand",
    liveScores: "Live scores",
    liveScoresHint: "Check ESPN for scores of matches in play when the page opens",
    liveTables: "Live tables",
    liveTablesHint: "Add the scores of matches in play to the league tables",
    liveNow: "Playing now",
    tierMain: "Main",
    tierSecondary: "Secondary",
    tierNone: "None",
    tierGroup: (team) => `Interest in ${team}`,
    clubsHeading: "Clubs",
    pickedMainRow: "Main",
    pickedSecondaryRow: "Secondary",
    noneYet: "None yet",
    addTeam: "Add a team",
    browseByLeague: "Browse by league",
    teamMoveToMain: "Move to main",
    teamMoveToSecondary: "Move to secondary",
    teamRemove: "Remove",
    customised: "Customised",
    confirmReset: "Reset to defaults?",
    confirmResetYes: "Reset",
    cancel: "Cancel",
    teamChip: (team, tier) => `${team}, ${tier}`,
    back: "Back",
    resetDefaults: "Reset to defaults",
    otherTeams: "Other",
    nationalTeams: "National teams",
    youthNationalTeams: "Youth national teams",
    noTeamsFound: "No teams found.",
    mainCount: (n) => `${n} main`,
    secondaryCount: (n) => `${n} secondary`,
    goalsCount: (n) => (n === 1 ? "1 goal" : `${n} goals`),
    assistsCount: (n) => (n === 1 ? "1 assist" : `${n} assists`),
    changesCount: (n) => (n === 1 ? "1 change" : `${n} changes`),
    goalTip: enGoalTip,
    redCardTip: (player, team, minute) => `Red card to ${player} (${team}), minute ${minute}`,
  },
};

/** Reads a stored value, falling back for anything that is not a known language. */
export function parseLang(raw: string | null): Lang {
  return raw === "pt" || raw === "en" ? raw : DEFAULT_LANG;
}

/** The language to start in; storage can throw (private mode), so it is wrapped. */
export function readLang(): Lang {
  if (typeof localStorage === "undefined") {
    return DEFAULT_LANG;
  }
  try {
    return parseLang(localStorage.getItem(STORAGE_KEY));
  } catch {
    return DEFAULT_LANG;
  }
}

/** Remembers the choice. Failing to is not worth surfacing. */
export function saveLang(lang: Lang): void {
  if (typeof localStorage === "undefined") {
    return;
  }
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // Remembering is a convenience.
  }
}
