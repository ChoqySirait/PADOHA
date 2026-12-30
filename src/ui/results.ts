import { Difficulty } from '../config/acts';
import { HudCopy } from '../core/i18n';
import { BestRecord, recordCampaignComplete } from '../core/save';
import { Session } from '../game/session';

const FEATHER = '<svg viewBox="0 0 12 34" aria-hidden="true"><path d="M6 1C10 8 11 17 7 25L6.4 33H5.6L5 25C1 17 2 8 6 1Z"/></svg>';

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

export function computeFeatherRank(s: Session): number {
  const st = s.campaign.stats;
  let score = 5;
  if (st.hits >= 2) score -= 1;
  if (st.hits >= 4) score -= 1;
  if (st.hits >= 7) score -= 1;
  if (st.perfectParries >= 2 || st.nearMisses >= 3) score += 1;
  if (st.unbrokenBindings >= 2) score += 1;
  if (st.hits === 0 && st.totalTime < 480) score = 5;
  return Math.max(1, Math.min(5, score));
}

/** Layar hasil akhir dengan angka yang menghitung naik selama 1,2 detik dan peringkat bulu 1-5. */
export class ResultsScreen {
  readonly element = document.createElement('div');
  private readonly titleEl: HTMLElement;
  private readonly noteEl: HTMLElement;
  private readonly badgeEl: HTMLElement;
  private readonly rankRow: HTMLElement;
  private readonly rankFeathers: HTMLElement[] = [];
  private readonly tableEl: HTMLElement;
  private readonly rows: Record<string, HTMLElement> = {};
  private readonly bestEl: HTMLElement;
  private readonly againBtn: HTMLButtonElement;
  private readonly titleBtn: HTMLButtonElement;
  private rafId: number | null = null;
  private copy: HudCopy;

  constructor(copy: HudCopy, onAgain: () => void, onToTitle: () => void) {
    this.copy = copy;
    this.element.className = 'hud-results';
    this.titleEl = document.createElement('h2');
    this.titleEl.className = 'hud-end-title';
    this.noteEl = document.createElement('p');
    this.noteEl.className = 'results-note';
    this.badgeEl = document.createElement('div');
    this.badgeEl.className = 'results-badge';
    this.rankRow = document.createElement('div');
    this.rankRow.className = 'results-rank';
    for (let i = 0; i < 5; i++) {
      const f = document.createElement('span');
      f.className = 'results-feather';
      f.innerHTML = FEATHER;
      this.rankFeathers.push(f);
      this.rankRow.append(f);
    }

    this.tableEl = document.createElement('div');
    this.tableEl.className = 'results-grid';
    for (const key of ['time', 'hits', 'parries', 'near', 'unbroken'] as const) {
      const row = document.createElement('div');
      row.className = 'results-row';
      const lbl = document.createElement('span');
      const val = document.createElement('span');
      val.className = 'results-val';
      row.append(lbl, val);
      this.tableEl.append(row);
      this.rows[key] = row;
    }

    this.bestEl = document.createElement('div');
    this.bestEl.className = 'results-best';

    const actions = document.createElement('div');
    actions.className = 'results-actions';
    this.againBtn = document.createElement('button');
    this.againBtn.type = 'button';
    this.againBtn.className = 'hud-again';
    this.againBtn.addEventListener('click', onAgain);
    this.titleBtn = document.createElement('button');
    this.titleBtn.type = 'button';
    this.titleBtn.className = 'results-secondary';
    this.titleBtn.addEventListener('click', onToTitle);
    actions.append(this.againBtn, this.titleBtn);

    this.element.append(this.titleEl, this.noteEl, this.badgeEl, this.rankRow, this.tableEl, this.bestEl, actions);
    this.setCopy(copy);
  }

  setCopy(copy: HudCopy): void {
    this.copy = copy;
    this.rows.time!.children[0]!.textContent = copy.time;
    this.rows.hits!.children[0]!.textContent = copy.hits;
    this.rows.parries!.children[0]!.textContent = copy.perfectParries;
    this.rows.near!.children[0]!.textContent = copy.nearMisses;
    this.rows.unbroken!.children[0]!.textContent = copy.unbrokenBindings;
    this.againBtn.textContent = copy.again;
    this.titleBtn.textContent = copy.toTitle;
  }

  hide(): void {
    this.cancelAnim();
    this.element.classList.remove('is-active');
  }

  show(s: Session, reducedMotion: boolean): void {
    this.cancelAnim();
    const won = s.phase === 'won';
    const st = s.campaign.stats;
    const totalTime = st.totalTime > 0 ? st.totalTime : s.playTime;
    const rank = won ? computeFeatherRank(s) : 1;
    const diff: Difficulty = s.campaign.difficulty;
    this.titleEl.textContent = won ? this.copy.won : this.copy.lost;
    const showLit = won && s.campaign.act === 4 && s.campaign.allLanternsLit;
    this.noteEl.textContent = showLit ? this.copy.lanternsLitNote : '';
    this.noteEl.style.display = showLit ? '' : 'none';

    let best: BestRecord | undefined;
    let isNewBest = false;
    if (won && s.campaign.act !== null) {
      const saved = recordCampaignComplete(diff, {
        time: totalTime,
        rank,
        hits: st.hits,
        perfectParries: st.perfectParries,
        nearMisses: st.nearMisses,
        unbrokenBindings: st.unbrokenBindings,
      });
      best = saved.data.bestRecords[diff];
      isNewBest = saved.isNewBest;
    }

    this.badgeEl.textContent = isNewBest ? this.copy.newRecord : '';
    this.badgeEl.style.display = isNewBest ? '' : 'none';
    this.bestEl.textContent = best ? `${this.copy.bestRecord}: ${formatTime(best.time)} · ${best.rank}/5` : '';
    this.rankFeathers.forEach((f, i) => f.classList.toggle('is-lit', i < rank));

    this.element.classList.add('is-active');
    this.againBtn.focus({ preventScroll: true });

    const setValues = (k: number): void => {
      this.rows.time!.children[1]!.textContent = formatTime(totalTime * k);
      this.rows.hits!.children[1]!.textContent = `${Math.round(st.hits * k)}`;
      this.rows.parries!.children[1]!.textContent = `${Math.round(st.perfectParries * k)}`;
      this.rows.near!.children[1]!.textContent = `${Math.round(st.nearMisses * k)}`;
      this.rows.unbroken!.children[1]!.textContent = `${Math.round(st.unbrokenBindings * k)}`;
    };

    if (reducedMotion) {
      setValues(1);
      return;
    }

    const start = performance.now();
    const duration = 1200;
    const tick = (now: number): void => {
      const u = Math.min(1, Math.max(0, (now - start) / duration));
      const eased = 1 - Math.pow(1 - u, 3);
      setValues(eased);
      if (u < 1) this.rafId = requestAnimationFrame(tick);
      else this.rafId = null;
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private cancelAnim(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }
}
