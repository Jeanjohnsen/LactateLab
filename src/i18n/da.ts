import type { Check, CompareNote, Grade, Level, MethodId, NoAnswer, VerdictReason, ZoneModel } from 'lactatelab'
import { eitherWay, type Say, type Texts } from './en'

/** "2,6" */
const comma = (v: number, digits?: number) => (digits === undefined ? String(v) : v.toFixed(digits)).replace('.', ',')
const mmol = (v: number) => `${comma(v, 1)} mmol/L`
const minutes = (v: number) => `${comma(v)} ${v === 1 ? 'minut' : 'minutter'}`

const level: Record<Level, { name: string; short: string; plain: string }> = {
  LT1: { name: 'Første tærskel (LT1)', short: 'LT1', plain: 'Her begynder laktaten at stige. Rolig træning ligger under den.' },
  LT2: { name: 'Anden tærskel (LT2)', short: 'LT2', plain: 'Her begynder laktaten at stikke af. Over den bliver du hurtigt træt.' },
}

const noAnswer: Record<NoAnswer | 'stopped-early' | 'crossed', string> = {
  'too-few-stages': 'Der er for få trin til denne metode.',
  'not-reached': 'Laktaten nåede aldrig så højt op i denne test.',
  'below-first-stage': 'Tærsklen ligger under det første trin. Start lettere næste gang.',
  'no-first-rise': 'Laktaten steg ikke med 0,4 mmol/L tidligt nok i testen.',
  'lines-cross-outside': 'Metodens to linjer mødes uden for testen.',
  'not-convex': 'Kurven bøjer ikke opad på den måde, metoden kræver.',
  'stopped-early': 'Testen stoppede for tidligt. Metoden kræver, at atleten fortsætter næsten til udmattelse.',
  crossed: 'LT1 blev højere end LT2, og det kan ikke passe. Tjek prøverne.',
}

const grade: Record<Grade, string> = { firm: 'Sikker', fair: 'Rimelig sikker', shaky: 'Usikker', none: 'Intet svar' }

function reason(r: VerdictReason, s: Say, stages: { intensity: number }[]): string {
  switch (r.code) {
    case 'no-answer':
      return noAnswer[r.reason]
    case 'wide-interval':
      return `Usikkerheden i prøverne betyder, at den kan ${s.pace ? 'være' : 'ligge'} ${eitherWay(r, s, s.pace ? ['langsommere', 'hurtigere'] : ['lavere', 'højere'], 'eller', 'op til')}.`
    case 'often-fails':
      return `Med lidt andre prøver finder metoden ofte ingen tærskel (${s.pct(r.share)} af gangene).`
    case 'one-stage': {
      const at = s.at(stages[r.stage]?.intensity ?? 0)
      return r.without === null
        ? `Svaret hviler på én prøve. Uden den ved ${at} er der intet svar.`
        : `Svaret afhænger meget af én prøve. Uden den ved ${at} ville det være ${s.at(r.without)}.`
    }
    case 'few-stages':
      return `Kun ${r.stages} trin. Gå efter 6 til 8.`
    case 'stopped-early':
      return `Den højeste laktat var ${mmol(r.peak)}. Kunne atleten have fortsat, er tallet for lavt.`
    case 'started-high':
      return 'Laktaten var høj allerede fra start, så den første stigning er svær at se.'
    case 'early-dip':
      return 'Laktaten faldt, før den steg, så den første stigning er svær at placere.'
    case 'last-stage-flat':
      return 'Laktaten fladede ud til sidst, og det forstyrrer denne metode.'
    case 'suspect-sample':
      return `Prøven ved ${s.at(r.intensity)} passer ikke med de andre.`
  }
}

function check(c: Check, s: Say): { title: string; text: string } {
  switch (c.code) {
    case 'too-few-stages':
      return { title: `${c.stages} af ${c.needed} trin`, text: `Skriv mindst ${c.needed} trin med laktat for at få et svar. Gå efter 6 til 8.` }
    case 'few-stages':
      return { title: `Kun ${c.stages} trin`, text: 'Kurven har ikke meget at støtte sig til. Brug mindre spring eller start lettere næste gang, så du får 6 til 8 trin.' }
    case 'missing-samples':
      return c.count === 1
        ? { title: 'Et trin mangler laktat', text: 'Det er ikke regnet med.' }
        : { title: `${c.count} trin mangler laktat`, text: 'De er ikke regnet med.' }
    case 'stopped-early':
      return c.severity === 'stop'
        ? { title: `Testen stoppede ved ${mmol(c.peak)}`, text: 'Det er for tidligt til metoder, der bruger hele kurven. Fortsæt næste gang, til atleten ikke kan holde belastningen. Eller vælg en metode, der aflæser et fast niveau.' }
        : { title: `Den højeste laktat var ${mmol(c.peak)}`, text: 'Fortsatte atleten til udmattelse? Så er det nok bare atletens niveau: i et studie sluttede halvdelen af den slags tests mellem 4 og 6 mmol/L. Kunne atleten have fortsat, giver Dmax-metoderne for lave tal.' }
    case 'started-high':
      return { title: `Laktaten var ${mmol(c.first)} fra start`, text: 'Det kan komme af mad, nerver, hård opvarmning eller en hård dag forinden. Start lettere, eller tag den første prøve om.' }
    case 'early-dip':
      return { title: 'Laktaten faldt i starten', text: `Den gik fra ${mmol(c.first)} til ${mmol(c.lowest)}. Det sker tit, når opvarmningen har været kort.` }
    case 'last-stage-flat':
      return { title: 'Det sidste trin ser lavt ud', text: `Laktaten steg med ${comma(c.rise, 1)} på det sidste trin og med ${comma(c.before, 1)} på trinnet før. Tjek den sidste prøve, og om det sidste trin blev gennemført.` }
    case 'suspect-sample':
      return { title: `Tjek prøven ved ${s.at(c.intensity)}`, text: `Den viser ${comma(c.measured, 1)}. De andre prøver peger på cirka ${comma(Math.max(0, c.expected), 1)}. Som regel skyldes det sved på fingeren.` }
    case 'curve-bends-back':
      return { title: 'Kurven knækker nedad til sidst', text: 'Det gør laktat ikke i en test, der bliver hårdere. En af de sidste prøver er nok forkert.' }
    case 'thresholds-crossed':
      return { title: 'LT1 blev højere end LT2', text: 'Det kan ikke passe, så der vises ingen zoner. Tjek hvileprøven og de første trin.' }
    case 'no-rest-sample':
      return { title: 'Ingen hvileprøve', text: 'Det første trin bruges som udgangspunkt i stedet. En prøve før opvarmningen gør LT1 mere præcis.' }
    case 'short-stages':
      return c.severity === 'warn'
        ? { title: 'Begge tærskler er nok for høje', text: `Med trin på ${minutes(c.minutes)} når laktaten ikke ud i blodet i tide. I et studie med trin på 1 minut lå LT1 på 244 watt i gennemsnit, mens rytternes åndedræt viste en første tærskel på 200 watt. Brug ikke LT1 som grænse på rolige dage. Brug trin på mindst 3 minutter, helst 4.` }
        : { title: `Trin på ${minutes(c.minutes)}`, text: 'Med trin på 3 minutter har Modificeret Dmax ligget 20 til 30 watt over det, ryttere kunne holde i 30 til 60 minutter. LT1 bliver også lidt højere.' }
  }
}

const method: Record<MethodId, string> = {
  baseline_plus: 'Hvor kurven når 0,5 mmol/L over hvileprøven.',
  baseline_plus_1: 'Hvor kurven når 1,0 mmol/L over hvileprøven. Mere stabil end + 0,5, men ligger højere end den første stigning.',
  log_log: 'To rette linjer gennem logaritmen af tallene. LT1 er der, hvor de mødes.',
  lt_ratio: 'Hvor der er mindst laktat i forhold til belastningen.',
  ltp1: 'Tre rette linjer i forlængelse af hinanden. LT1 er der, hvor de to første mødes.',
  fixed_2: 'Hvor kurven når 2 mmol/L. Samme tal for alle, uanset hvor de ligger i hvile.',
  mod_dmax: 'Det punkt, der ligger længst under en linje fra lige før den første tydelige stigning til den sidste prøve.',
  dmax: 'Det punkt, der ligger længst under en linje fra det første til det sidste trin.',
  exp_dmax: 'Dmax på en eksponentiel kurve. Meget stabil, men følger med, når testen starter eller stopper et andet sted.',
  log_poly_dmax: 'Modificeret Dmax, hvor linjen starter i punktet fra Log-log.',
  log_exp_dmax: 'Det samme på en eksponentiel kurve.',
  iat: '1,5 mmol/L over det punkt, hvor der er mindst laktat i forhold til belastningen.',
  ltp2: 'Tre rette linjer i forlængelse af hinanden. LT2 er der, hvor de to sidste mødes.',
  baseline_plus_15: 'Hvor kurven når 1,5 mmol/L over hvileprøven.',
  fixed_3: 'Hvor kurven når 3 mmol/L.',
  fixed_4: 'Hvor kurven når 4 mmol/L. Den ældste regel, og samme tal for alle.',
}

// Log-log and Dmax are called the same in Danish.
const methodNames: Partial<Record<MethodId, string>> = {
  baseline_plus: 'Hvile + 0,5',
  baseline_plus_1: 'Hvile + 1,0',
  lt_ratio: 'Laveste laktat/belastning',
  ltp1: 'Første knækpunkt (LTP1)',
  fixed_2: 'Fast grænse, 2 mmol/L',
  mod_dmax: 'Modificeret Dmax',
  exp_dmax: 'Eksponentiel Dmax',
  log_poly_dmax: 'Log-log modificeret Dmax',
  log_exp_dmax: 'Log-log eksponentiel Dmax',
  iat: 'Individuel tærskel (IAT)',
  ltp2: 'Andet knækpunkt (LTP2)',
  baseline_plus_15: 'Hvile + 1,5',
  fixed_3: 'Fast grænse, 3 mmol/L',
  fixed_4: 'Fast grænse, 4 mmol/L (OBLA)',
}

const zoneNames: Record<ZoneModel, { name: string; note: string; zones: [name: string, feel: string][] }> = {
  five: {
    name: 'Fem zoner',
    note: 'Zone 3 ligger mellem LT1 og LT2. Grænserne mellem 1 og 2 og mellem 4 og 5 er tommelfingerregler. Dem kan man ikke se i blodet.',
    zones: [
      ['Meget let', 'Restitution. Du kunne blive ved hele dagen.'],
      ['Let', 'Lang, jævn træning. Du kan tale i hele sætninger.'],
      ['Moderat', 'Mellem tærsklerne. Kun korte sætninger.'],
      ['Hårdt', 'Intervaller på 4 til 10 minutter. Et ord ad gangen.'],
      ['Meget hårdt', 'Korte, hårde intervaller. Ingen snak.'],
    ],
  },
  three: {
    name: 'Tre zoner',
    note: 'Under LT1, mellem tærsklerne og over LT2.',
    zones: [
      ['Let', 'Du kan tale i hele sætninger.'],
      ['Moderat', 'Kun korte sætninger.'],
      ['Hårdt', 'Et ord ad gangen eller slet ingen.'],
    ],
  },
  coggan: {
    name: 'Wattzoner (Coggan)',
    note: 'Lavet til FTP, din funktionelle tærskelwatt. Her bruges LT2 i stedet. Det er ikke det samme. Hvis Modificeret Dmax ligger over de watt, du kan holde i en time, er zonerne for hårde.',
    zones: [
      ['Aktiv restitution', 'Helt let pedaltråd.'],
      ['Udholdenhed', 'Et tempo, du kan holde hele dagen.'],
      ['Tempo', 'En frisk tur i gruppe.'],
      ['Tærskel', 'Intervaller på 10 til 30 minutter.'],
      ['VO2max', 'Intervaller på 3 til 8 minutter.'],
      ['Anaerob', 'Intervaller på et halvt til 3 minutter.'],
      ['Neuromuskulær', 'Spurter.'],
    ],
  },
}

const compareNotes: Record<CompareNote, string> = {
  'different-sport': 'De to tests er fra hver sin sportsgren og kan ikke sammenlignes.',
  'different-method': 'De to tests brugte hver sin metode. Her er begge aflæst med metoden fra den seneste.',
  'different-stage-length': 'Trinnene var ikke lige lange i de to tests. Det kan i sig selv flytte tærsklerne.',
  'different-steps': 'Springene mellem trinnene var ikke lige store i de to tests. Det kan i sig selv flytte tærsklerne.',
  'different-start': 'De to tests startede ikke ved samme belastning. Det flytter Dmax-metoderne.',
}

export const da: Texts = {
  locale: 'da-DK',
  decimalMark: ',',
  listSeparator: ' \u00b7 ',
  percent: (v) => `${v}\u00a0%`,
  app: 'LactateLab',
  pageTitle: 'LactateLab: tærskler fra en laktattest',
  to: 'til',
  noDate: 'Ingen dato',
  units: { watts: 'watt', speed: 'km/t', pace: '/km', 'pace-mile': '/mile', bpm: 'slag/min', mmol: 'mmol/L', wattsPerKg: 'watt/kg' },
  paceChange: (abs, seconds, unit) => (abs === 0 ? 'Ingen ændring' : `${abs} sek${unit} ${seconds > 0 ? 'hurtigere' : 'langsommere'}`),
  sport: { cycling: 'Cykling', running: 'Løb', rowing: 'Roning' },
  nav: { test: 'Test', day: 'Testdag', compare: 'Sammenlign', library: 'Bibliotek', report: 'Rapport', main: 'Hovedmenu' },
  level, grade, reason, check, noAnswer, method, methodNames, zoneNames, compareNotes,
  undo: 'Fortryd',
  close: 'Luk',
  cancel: 'Annuller',

  example: {
    banner: 'Det her er en opdigtet test, så du kan se, hvad du får.',
    start: 'Skriv mine egne tal',
    tag: 'Opdigtet eksempel',
    names: { 'Example rider': 'Eksempelrytter', 'Example runner': 'Eksempelløber' },
  },

  sheet: {
    title: 'Testen',
    sport: 'Sportsgren',
    athlete: 'Atlet',
    athletePlaceholder: 'Navn eller initialer',
    date: 'Dato',
    effort: { cycling: 'Belastning', running: 'Fart', rowing: 'Belastning' },
    pace: 'Tempo',
    show: 'Vis løb som',
    asPace: 'min/km',
    asPaceMile: 'min/mile',
    asSpeed: 'km/t',
    lactate: 'Laktat',
    heartRate: 'Puls',
    hrShort: 'Puls',
    rpe: 'RPE',
    rest: 'Hvile',
    restLabel: 'Laktat i hvile',
    stage: (n) => `Trin ${n}`,
    cell: (n, what) => `Trin ${n}, ${what.toLowerCase()}`,
    remove: (n) => `Fjern trin ${n}`,
    add: 'Tilføj trin',
    paste: 'Indsæt en tabel',
    clear: 'Ny test',
    cleared: 'En ny test er startet.',
    sportChanged: 'En ny test er startet i den anden sportsgren.',
    decimal: (v) => `Mente du ${comma(v / 10, 1)}?`,
    details: 'Flere oplysninger',
    minutes: 'Minutter pr. trin',
    lastMinutes: 'Gennemførte minutter på det sidste trin',
    lastMinutesHint: 'Kun hvis trinnet blev afbrudt.',
    mass: 'Kropsvægt, kg',
    meter: 'Laktatmåler',
    meters: { handheld: 'Håndholdt', laboratory: 'Laboratorieudstyr' },
    meterHint: 'Bestemmer, hvor stor usikkerhed der regnes med i hver prøve.',
    notes: 'Noter',
    notesPlaceholder: 'Søvn, mad, varme, hård træning dagene før',
    csv: 'Gem som CSV',
    save: 'Gem i biblioteket',
    saved: 'Gemt på denne enhed.',
    saveChanges: 'Gem ændringer',
    saveFailed: 'Browseren ville ikke gemme. Det sker i et privat vindue. Din test er stadig på skærmen.',
  },

  paste: {
    title: 'Indsæt en tabel',
    text: 'Kopiér rækkerne fra et regneark, en fil eller en besked. Først belastning, så laktat, puls og RPE. En række med overskrifter hjælper, men er ikke nødvendig.',
    label: 'Tabellen',
    placeholder: 'Hvile\t1,0\n120\t1,0\t108\n155\t1,1\t120\n190\t1,3\t132',
    found: (n, rest, skipped) =>
      `Fandt ${n} trin${rest ? ' og en hvileprøve' : ''}.${skipped ? ` ${skipped} ${skipped === 1 ? 'linje' : 'linjer'} kunne ikke læses.` : ''}`,
    none: 'Ingen trin fundet endnu.',
    use: 'Brug dem',
    file: 'Åbn fil',
    done: 'Tabellen har erstattet den test, der var her.',
  },

  result: {
    show: 'Vis resultatet',
    title: 'Tærsklerne',
    likely: (range) => `Sandsynligvis ${range}`,
    interval: 'Spændet dækker usikkerheden i prøverne. Det indeholder 9 ud af 10 gange den værdi, metoden ville give med fejlfri prøver. Det tager ikke højde for gode og dårlige dage.',
    empty: 'Skriv mindst 4 trin med laktat. Svaret kommer her, mens du skriver.',
    hr: (bpm) => `puls ${Math.round(bpm)}`,
    lastStage: (without) => `Uden det sidste trin ville den være ${without}. Dmax-metoder afhænger altid af det sidste trin, så gå helt til grænsen hver gang.`,
    firm: 'Prøverne passer godt sammen. En god test.',
    shortStages: (m, l) => `Med trin på ${minutes(m)} er ${l} nok for høj.${l === 'LT1' ? ' Hold dig et godt stykke under den på rolige dage.' : ''}`,
    easyTip: (v) => `Hold dig under ${v} på rolige dage. Det er den lave ende af spændet.`,
    report: 'Rapport til print',
    why: 'Hvorfor',
  },

  chart: {
    title: 'Laktatkurve',
    describe: (lt1, lt2) => `Laktat ved stigende belastning. LT1: ${lt1}. LT2: ${lt2}. Brug piletasterne til at aflæse kurven.`,
    lactate: 'Laktat, mmol/L',
    heartRate: 'Puls, slag/min',
    zones: 'Zoner',
    curve: 'Kurve',
    sample: 'Prøve',
    rest: (v) => `Hvile ${v}`,
    how: 'Vis, hvordan metoderne fandt tærsklerne',
    band: 'De farvede bånd viser, hvor tærsklerne sandsynligvis ligger.',
  },

  checks: {
    title: 'Værd at vide om denne test',
    good: 'Der er ikke noget, der ser forkert ud i denne test.',
  },

  zones: {
    title: 'Træningszoner',
    model: 'Zoner',
    zone: 'Zone',
    effort: 'Belastning',
    hr: 'Puls',
    // The column says what it is. Kept on one line, because it is the narrowest column on a phone.
    hrLimit: (v) => v.replaceAll(' ', '\u00a0'),
    below: (v) => `Under ${v}`,
    above: (v) => `Over ${v}`,
    slower: (v) => `Langsommere end ${v}`,
    faster: (v) => `Hurtigere end ${v}`,
    between: (a, b) => `${a} til ${b}`,
    none: 'Zonerne kommer frem, når begge tærskler har et svar.',
    shaky: 'LT1 eller LT2 er usikker i denne test, og det er zonegrænserne derfor også.',
  },

  methods: {
    title: 'Alle metoder',
    intro: 'Metoderne sætter grænsen forskellige steder. Vælg én, og hold fast i den. Hvis du skifter metode, flytter tallet sig, uden at atleten har ændret sig.',
    use: (name) => `Brug ${name}`,
    inUse: 'Bruges nu',
    method: 'Metode',
    result: 'Resultat',
    range: 'Sandsynligt spænd',
    source: 'Kilde',
    fatmax: 'FatMax, kun et indirekte mål',
    fatmaxText: 'Her er der mindst laktat i forhold til belastningen, og det er cirka der, fedtforbrændingen topper. Kun en test af åndedrættet kan måle det. Tallet bruges ikke til zonerne.',
  },

  compare: {
    title: 'Sammenlign to tests',
    intro: 'Se, hvad der har flyttet sig, og om det er mere end den forskel, der kan være på to tests, når formen er den samme.',
    before: 'Tidligere test',
    after: 'Senere test',
    current: 'På skærmen',
    empty: 'Der skal to tests til en sammenligning. Gem den, der er på skærmen, eller prøv med de opdigtede eksempler.',
    addExamples: 'Tilføj opdigtede eksempler',
    verdict: {
      higher: (l) => `${l} er steget.`,
      lower: (l) => `${l} er faldet.`,
      'within-noise': (l) => `${l}: ingen tydelig ændring.`,
      'cannot-tell': (l) => `${l}: kan ikke afgøres.`,
    },
    why: {
      higher: (needed) => `Ændringen er større end de ${needed}, to tests kan afvige, når formen er den samme.`,
      lower: (needed) => `Ændringen er større end de ${needed}, to tests kan afvige, når formen er den samme.`,
      'within-noise': (needed) => `To tests kan afvige ${needed}, selv om formen er den samme. Ændringen her er ikke større end det.`,
      'cannot-tell': () => 'En af de to tests giver intet svar for denne tærskel.',
    },
    limited: 'En af de to tests var for usikker til at vise en mindre ændring.',
    change: 'Ændring',
    chart: 'Begge kurver',
    band: 'Det grå bånd under kurverne viser, hvor meget to tests kan afvige, når formen er den samme. En udfyldt prik uden for båndet er en ændring, du kan tro på.',
    same: 'Ved samme belastning',
    sameText: 'Små ændringer ses først her. Lavere laktat og puls ved samme belastning er et godt tegn, men én lav prøve beviser ikke noget.',
    lactate: 'Laktat',
    hr: 'Puls',
    own: 'Min egen variation fra test til test, %',
    ownHint: 'Lad feltet stå tomt for at bruge den offentliggjorte værdi for metoden. Du finder din egen ved at teste den samme atlet to gange inden for en uge eller to.',
  },

  library: {
    title: 'Gemte tests',
    desktop: 'Dine tests ligger i en fil på denne computer og ingen andre steder. Tag en sikkerhedskopi en gang imellem.',
    browser: 'Dine tests ligger i denne browser på denne enhed og ingen andre steder. En browser kan rydde det, den har gemt, så tag en sikkerhedskopi en gang imellem.',
    empty: 'Ingen gemte tests endnu. Gem den test, der er på skærmen, eller indlæs en sikkerhedskopi.',
    unnamed: 'Uden navn',
    open: 'Åbn',
    openLabel: (who, when) => `Åbn ${who}, ${when}`,
    remove: 'Slet',
    removeLabel: (who, when) => `Slet ${who}, ${when}`,
    removed: 'Slettet.',
    backup: 'Gem en sikkerhedskopi',
    restore: 'Indlæs en sikkerhedskopi',
    restored: (n) => `${n} ${n === 1 ? 'test' : 'tests'} indlæst fra filen.`,
    unreadable: 'Filen er ikke en sikkerhedskopi fra LactateLab.',
    examples: 'Tilføj opdigtede eksempler',
    failed: 'Browseren giver ikke lov til at gemme tests. Det sker i et privat vindue.',
    opened: 'Åbnet.',
  },

  day: {
    title: 'Testdag',
    intro: 'Holder øje med tiden, siger til, når du skal tage en prøve, og kan betjenes med én tommelfinger.',
    first: 'Første trin',
    step: 'Stigning',
    minutes: 'Minutter pr. trin',
    pause: 'Pause til prøven, sekunder',
    pauseHint: 'Skriv 0, hvis du tager prøven, mens atleten fortsætter.',
    sound: 'Lyd og vibration',
    start: 'Gør testen klar',
    plan: 'Planen',
    planText: (stages, n) => `${stages} og så videre. ${minutes(n)} pr. trin, til atleten ikke kan mere.`,
    replaces: 'Testen har erstattet den, der var på skærmen. Du kan fortryde.',
    restTitle: 'Hvileprøve',
    restText: 'Tag den før opvarmningen. Tør den første dråbe af.',
    begin: 'Start trin 1',
    stageOf: (n, effort) => `Trin ${n}: ${effort}`,
    next: (effort) => `Næste: ${effort}`,
    left: 'tilbage af trinnet',
    leftPause: 'til næste trin',
    phase: { work: 'Hold belastningen', ready: 'Gør klar til prøven', pause: 'Tag prøven nu' },
    sampleNow: (n) => `Tag prøven for trin\u00a0${n} nu`,
    enterLactate: (what) => `Laktat, ${what}`,
    enterHr: (what) => `Puls, ${what}`,
    waiting: 'Puls nu og laktat, når trinnet er slut.',
    save: (v) => `Gem ${v}`,
    skip: 'Ingen prøve',
    erase: 'Slet ciffer',
    hold: 'Sæt på pause',
    resume: 'Fortsæt',
    held: 'Uret er på pause',
    stop: 'Stop testen',
    stopTitle: 'Atleten stoppede',
    stopText: (n, done, planned) => `Trin ${n} sluttede efter ${done} af ${planned}. Tag en sidste prøve nu.`,
    finish: 'Se resultatet',
    finishWithout: 'Afslut uden den',
    soFar: 'Indtil nu',
    enough: 'Nok til et svar. Det bliver bedre, jo længere atleten kan fortsætte.',
    more: (n) => `${n} ${n === 1 ? 'prøve' : 'prøver'} mere, før der er et svar.`,
    change: (n) => `Ret trin ${n}`,
    abandon: 'Forlad testen',
    abandonText: 'Vil du forlade testen uden et resultat? Det, du har skrevet, bliver slettet.',
    fit: (what, v) => `${what} indtil nu: ${v}`,
  },

  report: {
    title: 'Rapport fra trintest',
    print: 'Print eller gem som PDF',
    back: 'Tilbage til testen',
    summary: 'Kort fortalt',
    lt1: (v, hr) => `Din første tærskel ligger ved cirka ${v}${hr ? ` og ${hr}` : ''}. Træning under den er let for kroppen og kan vare længe.`,
    lt2: (v, hr) => `Din anden tærskel ligger ved cirka ${v}${hr ? ` og ${hr}` : ''}. Over den går der minutter og ikke timer, før du er træt.`,
    none: (l) => `Testen giver intet svar for ${l}.`,
    sure: 'Hvor sikkert er det?',
    sureText: { firm: 'Prøverne passer godt sammen.', fair: 'Godt nok at træne efter.', shaky: 'Brug det som en grov rettesnor.', none: '' },
    likely: (l, range) => `${l} ligger sandsynligvis fra ${range}.`,
    days: 'Den samme test en anden dag kan give nogle få procent mere eller mindre, selv om din form ikke har ændret sig.',
    zones: 'Dine træningszoner',
    since: (date) => `Siden ${date}`,
    next: 'Til næste test',
    same: 'Brug den samme måler, de samme trin og det samme tidspunkt på dagen.',
    data: 'Testen',
    how: 'Sådan blev det gjort',
    protocol: (n, meter) => `${n ? `Trin på ${minutes(n)}. ` : ''}Laktatmåler: ${meter.toLowerCase()}.`,
    methodLine: (l, name, source) => `${l}: ${name}. ${source}.`,
    notes: 'Noter',
    medical: 'Det her er træningsvejledning ud fra nogle få dråber blod. Det er ikke en medicinsk test og siger intet om dit helbred.',
    made: 'Lavet med LactateLab, som regner alt ud på din egen enhed.',
    missing: 'Der er ingen test at lave en rapport om endnu.',
  },

  footer: {
    privacy: 'Intet af det, du skriver, forlader enheden.',
    methods: 'Metoder og kilder (på engelsk)',
    code: 'Kildekode',
  },
}
