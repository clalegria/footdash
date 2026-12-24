import { useEffect, useState } from "react";
import {
  FEED_COLUMNS,
  itemLink,
  loadFeeds,
  type PickedItem,
  pickColumn,
  staleSourceNames,
} from "../../lib/feeds.js";
import { formatAge, formatDuration } from "../../lib/time.js";
import { useIsPhone } from "../../lib/useIsPhone.js";
import type { FeedColumnId, FeedsSnapshot } from "../../model.js";
import { Flag } from "../Flag.js";
import { useLang } from "../LangProvider.js";

export type FeedsState =
  | { status: "loading" }
  | { status: "failed" }
  | { status: "ready"; feeds: FeedsSnapshot };

/**
 * The feeds, fetched once, the first time `wanted` is true (the feeds view is shown), not on
 * every page load. Nothing else in the dashboard waits on it.
 */
export function useFeeds(wanted: boolean): FeedsState {
  const [state, setState] = useState<FeedsState>({ status: "loading" });
  const [started, setStarted] = useState(false);
  useEffect(() => {
    if (!wanted || started) return;
    setStarted(true);
    loadFeeds().then(
      (feeds) => setState({ status: "ready", feeds }),
      () => setState({ status: "failed" }),
    );
  }, [wanted, started]);
  return state;
}

/** One link: the title (two lines at most), then "Source · age · duration", with a small image if any. */
function FeedRow({
  item,
  column,
  now,
  isPhone,
}: {
  item: PickedItem;
  column: FeedColumnId;
  now: Date;
  isPhone: boolean;
}) {
  const { lang } = useLang();
  const link = itemLink(item, isPhone);
  const meta = [item.sourceName, formatAge(item.publishedUtc, now, lang)];
  if (item.durationSeconds !== undefined) {
    meta.push(formatDuration(item.durationSeconds));
  }
  return (
    <li>
      <a
        className="feed-item"
        href={link.href}
        target={link.newTab ? "_blank" : undefined}
        rel={link.newTab ? "noopener noreferrer" : undefined}
      >
        {item.imageUrl === undefined ? null : (
          <img
            className={column === "youtube" ? "feed-img feed-img-wide" : "feed-img"}
            src={item.imageUrl}
            alt=""
            loading="lazy"
          />
        )}
        <span className="feed-text">
          <span className="feed-title">{item.title}</span>
          <span className="feed-meta">{meta.join(" · ")}</span>
        </span>
      </a>
    </li>
  );
}

/** One column of the feeds view: a card styled like a league's, scrolling when its links do not fit. */
/** The mark before a column title: a flag for the press, a small glyph for the rest. */
function FeedIcon({ column }: { column: FeedColumnId }) {
  const { t } = useLang();
  if (column === "pt-news") {
    return <Flag code="pt" title={t.tvCountry.pt} />;
  }
  if (column === "en-news") {
    return <Flag code="gb" title={t.tvCountry.gb} />;
  }
  if (column === "podcasts") {
    // A microphone
    return (
      <svg className="feed-icon" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
        <rect x="9" y="2" width="6" height="12" rx="3" fill="currentColor" />
        <path
          d="M5 11a7 7 0 0 0 14 0M12 18v4M8 22h8"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  // The YouTube play button
  return (
    <svg className="feed-icon" width="16" height="12" viewBox="0 0 24 17" aria-hidden="true">
      <rect width="24" height="17" rx="4" fill="#ff0000" />
      <path d="M9.5 4.5v8l7-4z" fill="#ffffff" />
    </svg>
  );
}

function FeedCard({
  feeds,
  column,
  now,
}: {
  feeds: FeedsSnapshot;
  column: FeedColumnId;
  now: Date;
}) {
  const { t } = useLang();
  const isPhone = useIsPhone();
  const items = pickColumn(feeds.sources, column);
  const stale = staleSourceNames(feeds.sources, column, now);
  return (
    <section className="lg feed-card" aria-label={t.feedColumnTitle(column)}>
      <div className="lg-head">
        <h2>
          <FeedIcon column={column} />
          {t.feedColumnTitle(column)}
        </h2>
      </div>
      <div className="feed-list">
        {items.length === 0 ? (
          <p className="feed-note">{t.feedsEmptyColumn}</p>
        ) : (
          <ul>
            {items.map((item) => (
              <FeedRow key={item.url} item={item} column={column} now={now} isPhone={isPhone} />
            ))}
          </ul>
        )}
        {stale.length === 0 ? null : <p className="feed-note">{t.feedsStale(stale)}</p>}
      </div>
    </section>
  );
}

/** The four columns' cards, in order: pt-news, en-news, podcasts, youtube. */
export function feedCards(feeds: FeedsSnapshot, now: Date) {
  return FEED_COLUMNS.map((column) => ({
    key: column,
    node: <FeedCard feeds={feeds} column={column} now={now} />,
  }));
}

/** What the tables area shows instead of the cards while the feeds load or are not there. */
export function FeedsMessage({ state }: { state: FeedsState }) {
  const { t } = useLang();
  if (state.status === "ready") return null;
  return (
    <p className="empty-view">{state.status === "loading" ? t.feedsLoading : t.feedsUnavailable}</p>
  );
}
