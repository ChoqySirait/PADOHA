import { getCopy } from '../core/i18n';
import { AppSettings, SettingsStore } from '../core/settings';
import { Director } from '../core/director';
import { AboutScreen } from './about';
import { LoadingVeil } from './loading';
import { SettingsMenu } from './settings-menu';
import { TitleScreen } from './title';

export type ScreenMode = 'title' | 'settings' | 'about' | 'play';

export class AppShell {
  private readonly root: HTMLDivElement;
  private readonly loading: LoadingVeil;
  private readonly title: TitleScreen;
  private readonly settings: SettingsMenu;
  private readonly about: AboutScreen;
  private readonly playHint: HTMLButtonElement;
  private readonly playHintText: HTMLSpanElement;
  private readonly statusBanner: HTMLDivElement;
  private mode: ScreenMode = 'title';

  constructor(
    private readonly store: SettingsStore,
    private readonly director: Director,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'ui-root';

    const copy = getCopy(this.store.current.locale);
    this.loading = new LoadingVeil(copy);

    this.title = new TitleScreen(copy, {
      onStart: () => this.setMode('play'),
      onOpenSettings: () => this.setMode('settings'),
      onOpenAbout: () => this.setMode('about'),
      onToggleFullscreen: () => void this.toggleFullscreen(),
    });

    this.settings = new SettingsMenu(
      this.store,
      () => this.setMode('title'),
      () => void this.toggleFullscreen(),
    );

    this.about = new AboutScreen(copy, () => this.setMode('title'));

    this.playHint = document.createElement('button');
    this.playHint.type = 'button';
    this.playHint.className = 'play-hint';
    const escCap = document.createElement('span');
    escCap.className = 'keycap';
    escCap.textContent = 'Esc';
    this.playHintText = document.createElement('span');
    this.playHintText.textContent = copy.playHint;
    this.playHint.append(escCap, this.playHintText);
    this.playHint.addEventListener('click', () => this.setMode('title'));

    this.statusBanner = document.createElement('div');
    this.statusBanner.className = 'status-banner is-hidden';
    this.statusBanner.textContent = copy.contextLost;

    this.root.append(this.title.element, this.settings.element, this.about.element);
    document.body.append(this.director.hud.element, this.root, this.playHint, this.loading.element, this.statusBanner);

    this.applyDomSettings(this.store.current);
    this.store.subscribe((next) => this.applyDomSettings(next));

    window.addEventListener('keydown', this.handleKeyDown);
    document.addEventListener('fullscreenchange', this.handleFullscreenChange);
  }

  finishLoading(): void {
    this.loading.hide();
    this.setMode('title');
  }

  showContextLost(lost: boolean): void {
    this.statusBanner.classList.toggle('is-hidden', !lost);
  }

  setMode(next: ScreenMode): void {
    const was = this.mode;
    this.mode = next;
    this.title.hide();
    this.settings.hide();
    this.about.hide();
    this.playHint.classList.toggle('is-active', next === 'play');

    if (next === 'title') {
      if (was === 'play') this.director.quit();
      this.title.show();
    } else if (next === 'settings') {
      this.settings.show();
    } else if (next === 'about') {
      this.about.show();
    } else {
      (document.activeElement as HTMLElement | null)?.blur();
      this.director.play();
    }
  }

  dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    document.removeEventListener('fullscreenchange', this.handleFullscreenChange);
    this.root.remove();
    this.playHint.remove();
    this.loading.element.remove();
    this.statusBanner.remove();
  }

  private applyDomSettings(settings: AppSettings): void {
    const docEl = document.documentElement;
    docEl.lang = settings.locale;
    docEl.dataset.textScale = settings.textScale;
    docEl.dataset.reducedMotion = String(settings.reducedMotion);

    const copy = getCopy(settings.locale);
    this.loading.setCopy(copy);
    this.title.setCopy(copy, Boolean(document.fullscreenElement));
    this.settings.sync();
    this.about.setCopy(copy);
    this.playHintText.textContent = copy.playHint;
    this.statusBanner.textContent = copy.contextLost;
  }

  private async toggleFullscreen(): Promise<void> {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Browser atau mode embed menolak layar penuh; abaikan dengan tenang.
    }
  }

  private readonly handleFullscreenChange = (): void => {
    const copy = getCopy(this.store.current.locale);
    this.title.setFullscreen(Boolean(document.fullscreenElement), copy);
    this.settings.sync();
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'f' || event.key === 'F') {
      if (!event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        void this.toggleFullscreen();
        return;
      }
    }
    if (this.mode !== 'play') {
      if (event.key.startsWith('Arrow') || event.key === 'Tab') this.director.ui('move');
      else if (event.key === 'Enter' || event.key === 'Escape' || event.key === ' ') this.director.ui('select');
    }
    if (this.mode === 'title') {
      this.title.handleKey(event);
    } else if (this.mode === 'settings') {
      this.settings.handleKey(event);
    } else if (this.mode === 'about') {
      this.about.handleKey(event);
    } else if (this.mode === 'play' && event.key === 'Escape') {
      event.preventDefault();
      this.setMode('title');
    }
  };
}
