import { ActId, Difficulty } from '../config/acts';
import { Copy, getCopy } from '../core/i18n';
import { loadProgress } from '../core/save';
import { AppSettings, SettingsStore } from '../core/settings';
import { Director } from '../core/director';
import { AboutScreen } from './about';
import { LoadingVeil } from './loading';
import { PauseScreen } from './pause';
import { PhotoMode } from './photo';
import { SettingsMenu } from './settings-menu';
import { TitleScreen } from './title';

export type ScreenMode = 'title' | 'settings' | 'about' | 'play' | 'pause' | 'photo';

export class AppShell {
  private readonly root: HTMLDivElement;
  private readonly loading: LoadingVeil;
  private readonly title: TitleScreen;
  private readonly pause: PauseScreen;
  private readonly photo: PhotoMode;
  private readonly settings: SettingsMenu;
  private readonly about: AboutScreen;
  private readonly playHint: HTMLButtonElement;
  private readonly playHintText: HTMLSpanElement;
  private readonly statusBanner: HTMLDivElement;
  private mode: ScreenMode = 'title';
  private settingsReturn: 'title' | 'pause' = 'title';

  constructor(
    private readonly store: SettingsStore,
    private readonly director: Director,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'ui-root';

    const copy = getCopy(this.store.current.locale);
    this.loading = new LoadingVeil(copy);

    this.title = new TitleScreen(copy, {
      onContinue: (act) => this.startGame(act, 'normal'),
      onStartDifficulty: (diff) => this.startGame(1, diff),
      onOpenSettings: () => this.openSettings('title'),
      onOpenAbout: () => this.setMode('about'),
      onToggleFullscreen: () => void this.toggleFullscreen(),
    });
    this.director.onQuitToTitle = () => this.quitToTitle();
    this.refreshTitleSave();

    this.pause = new PauseScreen(copy, {
      onResume: () => this.resumeGame(),
      onOpenPhoto: () => this.openPhoto(),
      onRestart: () => this.startGame(),
      onOpenSettings: () => this.openSettings('pause'),
      onQuitToTitle: () => this.quitToTitle(),
    });

    this.photo = new PhotoMode(copy, {
      onOrbit: (dYaw, dPitch) => this.director.orbitPhoto(dYaw, dPitch),
      onZoom: (delta) => this.director.zoomPhoto(delta),
      onPan: (right, forward, dt) => this.director.panPhoto(right, forward, dt),
      onCapture: (done) => this.director.capturePhoto(done),
      onClose: () => this.closePhoto(),
    });

    this.settings = new SettingsMenu(
      this.store,
      () => this.setMode(this.settingsReturn),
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
    this.playHint.addEventListener('click', () => this.handlePlayEscape());

    this.statusBanner = document.createElement('div');
    this.statusBanner.className = 'status-banner is-hidden';
    this.statusBanner.textContent = copy.contextLost;

    this.root.append(this.title.element, this.pause.element, this.photo.element, this.settings.element, this.about.element);
    document.body.append(
      this.director.hud.element,
      this.director.touch.element,
      this.root,
      this.playHint,
      this.director.touch.rotateVeil,
      this.loading.element,
      this.statusBanner,
    );

    this.director.onPauseRequest = () => {
      if (this.mode === 'play') this.pauseGame();
      else if (this.mode === 'pause') this.resumeGame();
    };

    this.applyDomSettings(this.store.current);
    this.store.subscribe((next) => this.applyDomSettings(next));

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('fullscreenchange', this.handleFullscreenChange);
  }

  setLoadingProgress(fraction: number, stageKey: keyof Copy['loadingStages']): void {
    const copy = getCopy(this.store.current.locale);
    this.loading.setProgress(fraction, copy.loadingStages[stageKey]);
  }

  finishLoading(): void {
    this.loading.hide();
    this.setMode('title');
  }

  showContextLost(lost: boolean): void {
    this.statusBanner.classList.toggle('is-hidden', !lost);
  }

  tick(dt: number): void {
    if (this.mode === 'photo') this.photo.update(dt);
  }

  setMode(next: ScreenMode): void {
    this.mode = next;
    this.title.hide();
    this.pause.hide();
    this.photo.hide();
    this.settings.hide();
    this.about.hide();
    this.playHint.classList.toggle('is-active', next === 'play');

    if (next === 'title') {
      this.refreshTitleSave();
      this.title.show();
    } else if (next === 'pause') {
      this.pause.show();
    } else if (next === 'photo') {
      this.photo.show();
    } else if (next === 'settings') {
      this.settings.show();
    } else if (next === 'about') {
      this.about.show();
    } else {
      (document.activeElement as HTMLElement | null)?.blur();
    }
  }

  dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('fullscreenchange', this.handleFullscreenChange);
    this.photo.dispose();
    this.root.remove();
    this.playHint.remove();
    this.loading.element.remove();
    this.statusBanner.remove();
  }

  private refreshTitleSave(): void {
    const p = loadProgress();
    const copy = getCopy(this.store.current.locale);
    this.title.setSavedState(p.highestAct >= 2 ? p.highestAct : null, p.completed, copy);
  }

  private startGame(act: ActId = 1, difficulty: Difficulty = 'normal'): void {
    this.setMode('play');
    this.director.play(act, difficulty);
  }

  private pauseGame(): void {
    if (this.director.session.phase !== 'playing') return;
    this.director.pause();
    this.setMode('pause');
  }

  private resumeGame(): void {
    this.director.resume();
    this.setMode('play');
  }

  private quitToTitle(): void {
    this.director.quit();
    this.setMode('title');
  }

  private openPhoto(): void {
    this.director.enterPhotoMode();
    this.setMode('photo');
  }

  private closePhoto(): void {
    this.director.exitPhotoMode();
    this.setMode('pause');
  }

  private openSettings(returnTo: 'title' | 'pause'): void {
    this.settingsReturn = returnTo;
    this.setMode('settings');
  }

  private handlePlayEscape(): void {
    if (this.director.session.phase === 'playing') this.pauseGame();
    else this.quitToTitle();
  }

  private applyDomSettings(settings: AppSettings): void {
    const docEl = document.documentElement;
    docEl.lang = settings.locale;
    docEl.dataset.textScale = settings.textScale;
    docEl.dataset.reducedMotion = String(settings.reducedMotion);

    const copy = getCopy(settings.locale);
    this.loading.setCopy(copy);
    this.title.setCopy(copy, Boolean(document.fullscreenElement));
    this.pause.setCopy(copy);
    this.photo.setCopy(copy);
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

  private readonly handleWindowBlur = (): void => {
    if (this.mode === 'play' && this.director.session.phase === 'playing') {
      this.pauseGame();
    }
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'f' || event.key === 'F') {
      if (!event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        void this.toggleFullscreen();
        return;
      }
    }
    if (this.mode !== 'play' && this.mode !== 'photo') {
      if (event.key.startsWith('Arrow') || event.key === 'Tab') this.director.ui('move');
      else if (event.key === 'Enter' || event.key === 'Escape' || event.key === ' ') this.director.ui('select');
    }
    if (this.mode === 'title') {
      this.title.handleKey(event);
    } else if (this.mode === 'pause') {
      this.pause.handleKey(event);
    } else if (this.mode === 'photo') {
      this.photo.handleKey(event);
    } else if (this.mode === 'settings') {
      this.settings.handleKey(event);
    } else if (this.mode === 'about') {
      this.about.handleKey(event);
    } else if (this.mode === 'play' && event.key === 'Escape') {
      event.preventDefault();
      this.handlePlayEscape();
    }
  };
}
