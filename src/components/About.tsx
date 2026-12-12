import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { ABOUT_TABS, type AboutTab } from "../lib/aboutTabs.js";
import type { Lang } from "../lib/i18n.js";
import { calendarDays, formatLongDay } from "../lib/time.js";
import type { Release } from "../lib/whatsNew.js";
import { Flag } from "./Flag.js";
import { useLang } from "./LangProvider.js";

/**
 * The About page: who made this and why, what's new, what is known to be missing or
 * wrong, and where to report a bug.
 *
 * The words below are the owner's, theirs to rewrite: written in English, with a Portuguese
 * translation made by AI, and the language toggle picks one. Tab names and the page heading
 * come from `src/lib/i18n.ts`.
 */
export function About({
  tab,
  releases,
  bugReport,
  today = new Date(),
}: {
  tab: AboutTab;
  releases: readonly Release[];
  /** The bug report form's address (`bugReportUrl`), or null while there is no form. */
  bugReport: string | null;
  /** The day the owner's age is counted on; a test can fix it. */
  today?: Date;
}) {
  const { t, lang } = useLang();
  const age = yearsOld(AUTHOR_BORN, today);
  return (
    <>
      <div className="settings-top">
        <h1>{t.aboutHeadings[tab]}</h1>
      </div>
      <nav className="about-tabs" aria-label={t.aboutTabsLabel}>
        {ABOUT_TABS.map((one) => (
          <Link
            key={one}
            to="/about"
            search={{ tab: one }}
            className="about-tab"
            aria-current={one === tab ? "page" : undefined}
          >
            {t.aboutTabs[one]}
          </Link>
        ))}
      </nav>
      <div className="about" lang={lang}>
        {lang === "pt" ? <AiNote /> : null}
        {tab === "about" && lang === "en" ? <AboutTextEn age={age} /> : null}
        {tab === "about" && lang === "pt" ? <AboutTextPt age={age} /> : null}
        {tab === "whats-new" ? <WhatsNew releases={releases} lang={lang} today={today} /> : null}
        {tab === "known-issues" ? <KnownIssues lang={lang} /> : null}
        {tab === "submit-bug" ? <SubmitBug href={bugReport} lang={lang} /> : null}
      </div>
    </>
  );
}

function Section({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <section>
      <h2>{heading}</h2>
      {children}
    </section>
  );
}

/** A link out of the site, in running text. */
function Out({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className="about-out" href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  );
}

/** The owner's birthday, as year, month (1-12) and day. */
const REPOSITORY = "https://github.com/clalegria/footdash";
const AUTHOR_BORN = { year: 1986, month: 2, day: 25 } as const;

/** How old someone born on `born` is on `today`: a year older from their birthday on. */
export function yearsOld(
  born: { readonly year: number; readonly month: number; readonly day: number },
  today: Date,
): number {
  const month = today.getMonth() + 1;
  const birthdayPassed =
    month > born.month || (month === born.month && today.getDate() >= born.day);
  return today.getFullYear() - born.year - (birthdayPassed ? 0 : 1);
}

/** The first line of every Portuguese tab: the words were written in English first. */
function AiNote() {
  return (
    <p className="ai-note">
      <em>
        Texto escrito originalmente em inglês, traduzido automaticamente para português via
        inteligência artificial.
      </em>
    </p>
  );
}

function AboutTextEn({ age }: { age: number }) {
  return (
    <>
      <Section heading="Who I am">
        <p>
          I&rsquo;m <strong>Cláudio</strong>, a {age}-year-old software developer from Madeira
          Island, Portugal <Flag code="pt" title="Portugal" />, specialised in legacy banking
          applications.
        </p>
        <p>
          In 2026 I got into building small web apps written entirely by AI agents, as a part-time
          hobby, and this is one of them.
        </p>
      </Section>
      <Section heading="What is this?">
        <p>
          A personal dashboard I can glance at to answer one question: &ldquo;what&rsquo;s going on
          in football this week?&rdquo;. For the main competitions I follow, it shows the league
          tables, results and fixtures, which Portuguese TV channel shows each match, goalscorers,
          and highlights. I built it around my own needs, but I&rsquo;m trying to make it a bit
          flexible through the settings page.
        </p>
        <p>It&rsquo;s designed for a desktop computer and not as suitable to phones.</p>
      </Section>
      <Section heading="What it isn’t">
        <p>
          No player, squad or transfer data, no match stats, and no betting. For that, try{" "}
          <Out href="https://www.zerozero.pt">Zerozero</Out> or{" "}
          <Out href="https://www.transfermarkt.pt">Transfermarkt</Out>.
        </p>
      </Section>
      <Section heading="How it works">
        <p>
          A scheduled job fetches the data about once an hour, mainly from ESPN&rsquo;s public site
          data, into one snapshot served from Cloudflare. There is no server and no database. TV
          channels come from rights lists I keep by hand plus ESPN; highlights are videos from
          official YouTube channels, paired with matches by their titles. Your settings (teams,
          layout, theme, language) are saved in your browser only.
        </p>
      </Section>
      <Section heading="How it was made">
        <p>
          Almost entirely vibe-coded with Claude Code, starting on 21 November 2026. It is built
          with TypeScript, React, Vite and TanStack Router, and the data is plain JSON files. You
          can check the codebase on my <Out href={REPOSITORY}>GitHub</Out>.
        </p>
      </Section>
      <Section heading="Credits">
        <p>
          See my <Out href={REPOSITORY}>GitHub</Out>. &copy; 2026 Cláudio Alegria, all rights
          reserved. An unofficial fan project, not connected to any league, club, broadcaster or
          data provider. Match data is from ESPN, with some occasional exceptions coming from
          TheSportsDB; highlight videos belong to their YouTube channels, and the headlines,
          podcasts and videos in the news view belong to their publishers.
        </p>
      </Section>
    </>
  );
}

function AboutTextPt({ age }: { age: number }) {
  return (
    <>
      <Section heading="Quem sou">
        <p>
          Sou o <strong>Cláudio</strong>, um programador de {age} anos da Ilha da Madeira, Portugal{" "}
          <Flag code="pt" title="Portugal" />, especializado em aplicações bancárias <em>legacy</em>
          .
        </p>
        <p>
          Em 2026 comecei a criar pequenas aplicações web escritas inteiramente por agentes de IA,
          como passatempo nos tempos livres, e esta é uma delas.
        </p>
      </Section>
      <Section heading="O que é isto?">
        <p>
          Um painel pessoal a que posso dar uma vista de olhos rápida para responder a uma pergunta:
          &ldquo;o que se passa esta semana no mundo do futebol?&rdquo;. Para as principais
          competições que acompanho, mostra as classificações, os resultados e o calendário dos
          jogos, o canal de TV português que transmite cada jogo, os marcadores e os resumos.
          Criei-o à medida das minhas necessidades, mas estou a tentar torná-lo um pouco flexível
          através da página de definições.
        </p>
        <p>Foi pensado para um computador e não é tão adequado a telemóveis.</p>
      </Section>
      <Section heading="O que não é">
        <p>
          Não tem dados de jogadores, plantéis ou transferências, estatísticas de jogo, nem apostas.
          Para isso, experimente o <Out href="https://www.zerozero.pt">Zerozero</Out> ou o{" "}
          <Out href="https://www.transfermarkt.pt">Transfermarkt</Out>.
        </p>
      </Section>
      <Section heading="Como funciona">
        <p>
          Uma tarefa agendada vai buscar os dados mais ou menos de hora a hora, sobretudo aos dados
          públicos do site da ESPN, e guarda-os num único ficheiro servido a partir da Cloudflare.
          Não há servidor nem base de dados. Os canais de TV vêm de listas de direitos que mantenho
          à mão, mais a ESPN; os resumos são vídeos de canais oficiais do YouTube, associados aos
          jogos pelo título. As suas definições (equipas, disposição, tema, idioma) ficam guardadas
          apenas no seu browser.
        </p>
      </Section>
      <Section heading="Como foi feito">
        <p>
          Quase todo feito em vibe-coding com o Claude Code, a partir de 21 de novembro de 2026. Usa
          TypeScript, React, Vite e TanStack Router, e os dados são simples ficheiros JSON. Pode ver
          o código no meu <Out href={REPOSITORY}>GitHub</Out>.
        </p>
      </Section>
      <Section heading="Créditos">
        <p>
          Veja o meu <Out href={REPOSITORY}>GitHub</Out>. &copy; 2026 Cláudio Alegria, todos os
          direitos reservados. Um projeto de fã não oficial, sem ligação a qualquer liga, clube,
          canal de televisão ou fornecedor de dados. Os dados dos jogos são da ESPN, com algumas
          exceções pontuais vindas do TheSportsDB; os vídeos dos resumos pertencem aos respetivos
          canais do YouTube, e as notícias, podcasts e vídeos da vista de notícias pertencem aos
          respetivos autores.
        </p>
      </Section>
    </>
  );
}

/**
 * One block per day, newest first, the day written in full in the chosen language. Days
 * from the last week (and always the newest day) start open; older days are native
 * <details>, collapsed to the day and its number of changes, so the list stays short and
 * needs no script to open.
 */
function WhatsNew({
  releases,
  lang,
  today,
}: {
  releases: readonly Release[];
  lang: Lang;
  today: Date;
}) {
  const { t } = useLang();
  // The first Madeira day of the last 7, today included.
  const firstOpenDay = calendarDays(today, 6, 0)[0]?.key ?? "";
  return (
    <>
      {releases.map((release, index) => (
        <details
          key={release.date}
          className="release"
          open={index === 0 || release.date >= firstOpenDay}
        >
          <summary>
            <h2>{formatLongDay(release.date, lang)}</h2>
            <span className="release-count">{t.changesCount(release.items.length)}</span>
          </summary>
          <ul>
            {release.items.map((item) => (
              <li key={item.en}>{item[lang]}</li>
            ))}
          </ul>
        </details>
      ))}
    </>
  );
}

const KNOWN_ISSUES: readonly { en: string; pt: string }[] = [
  {
    en: "The phone layout is basic: one league and one day at a time. It works best on a laptop or desktop screen.",
    pt: "A versão para telemóvel é simples: uma liga e um dia de cada vez. Funciona melhor num portátil ou computador.",
  },
  {
    en: "TV channels come from rights lists kept by hand and can be wrong or missing, especially for smaller competitions.",
    pt: "Os canais de TV vêm de listas de direitos mantidas à mão e podem estar errados ou em falta, sobretudo nas competições mais pequenas.",
  },
  {
    en: "Highlights are matched by video title, so some matches have none, or may occasionally link to videos that aren’t the real highlights; for some competitions, highlights are mostly or entirely missing.",
    pt: "Os resumos são associados pelo título do vídeo, por isso alguns jogos não têm resumo, ou podem ocasionalmente ter um vídeo que não é o verdadeiro resumo; em algumas competições, faltam quase todos ou mesmo todos.",
  },
  {
    en: "Goals and assists tables can occasionally take a few hours to catch up, mostly in smaller leagues.",
    pt: "As tabelas de golos e assistências podem ocasionalmente demorar algumas horas a atualizar, sobretudo nas ligas mais pequenas.",
  },
  {
    en: "Some highlight videos may be blocked in your country.",
    pt: "Alguns vídeos de resumos podem estar bloqueados no seu país.",
  },
  {
    en: "There’s no time zone setting yet: match times are shown in mainland Portugal and Madeira time.",
    pt: "Ainda não há definição de fuso horário: as horas dos jogos aparecem na hora de Portugal continental e da Madeira.",
  },
  {
    en: "The cut-off lines in league tables (European places, relegation) might not be fully correct.",
    pt: "As linhas de corte nas classificações (lugares europeus, descida) podem não estar totalmente certas.",
  },
  {
    en: "Some domestic cups aren’t shown yet.",
    pt: "Algumas taças nacionais ainda não aparecem.",
  },
  {
    en: "Your settings are saved in this browser only: they don’t follow you to another device.",
    pt: "As definições ficam guardadas apenas neste browser: não passam para outro dispositivo.",
  },
  {
    en: "The order of teams within league tables isn’t always 100% correct when teams have the same number of points, and there might be occasional bugs with the ▲▼ arrows next to teams. Those are meant to show if a team has moved up or down in the last 3 days, but the logic to show them or not might not always be 100% correct.",
    pt: "A ordem das equipas nas tabelas das ligas nem sempre está 100% correta quando há equipas com o mesmo número de pontos, e pode haver erros ocasionais nas setas ▲▼ junto às equipas. Servem para mostrar se uma equipa subiu ou desceu nos últimos 3 dias, mas a lógica que decide mostrá-las ou não pode nem sempre estar 100% correta.",
  },
];

function KnownIssues({ lang }: { lang: Lang }) {
  return (
    <ul>
      {KNOWN_ISSUES.map((issue) => (
        <li key={issue.en}>{issue[lang]}</li>
      ))}
    </ul>
  );
}

/** Where to report a bug: the form, opened with the snapshot time and language filled in. */
function SubmitBug({ href, lang }: { href: string | null; lang: Lang }) {
  if (href === null) {
    return lang === "pt" ? (
      <p>O formulário de erros ainda não está configurado.</p>
    ) : (
      <p>The bug report form isn&rsquo;t set up yet. Until it is, tell me directly.</p>
    );
  }
  return lang === "pt" ? (
    <p>
      Encontrou algum erro? Diga-me no <Out href={href}>formulário de erros</Out>. Abre já com a
      hora dos dados e o seu idioma preenchidos, para eu ver o que viu. Nada é enviado até submeter
      o formulário, que está alojado na Google.
    </p>
  ) : (
    <p>
      Found something wrong? Tell me in the <Out href={href}>bug report form</Out>. It opens with
      the snapshot time and your language already filled in, so I can see what you saw. Nothing is
      sent until you submit the form, which is hosted by Google.
    </p>
  );
}
