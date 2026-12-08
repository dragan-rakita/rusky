import { DEFAULT_SETTINGS, SETTINGS_KEY, THEME_KEY, THEME_MODES } from './constants';

function readSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    // Devices may still hold one `level` for the language that was open.
    const { level, ...stored } = JSON.parse(raw) as Partial<Settings> & { level?: string };
    const values = { ...DEFAULT_SETTINGS, ...stored };
    if (level && !stored.byLanguage) values.byLanguage = { [values.language]: { level } };
    return values;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function readTheme(): ThemeMode {
  try {
    const raw = localStorage.getItem(THEME_KEY);
    return THEME_MODES.some((m) => m.value === raw) ? (raw as ThemeMode) : 'system';
  } catch {
    return 'system';
  }
}

class SettingsStore {
  values = $state<Settings>(DEFAULT_SETTINGS);
  theme = $state<ThemeMode>('system');
  systemDark = $state(false);
  resolvedTheme = $derived<'light' | 'dark'>(
    this.theme === 'system' ? (this.systemDark ? 'dark' : 'light') : this.theme,
  );

  init() {
    this.values = readSettings();
    this.theme = readTheme();
    const query = matchMedia('(prefers-color-scheme: dark)');
    this.systemDark = query.matches;
    query.addEventListener('change', (e) => (this.systemDark = e.matches));
  }

  update(patch: Partial<Settings>) {
    this.values = { ...this.values, ...patch };
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.values));
    } catch {
      // Private browsing can refuse storage; the choice still holds for this visit.
    }
  }

  of(code: string): LanguageSettings {
    return this.values.byLanguage[code] ?? {};
  }

  /** Leaving a key undefined drops it: the language takes the default again. */
  updateLanguage(code: string, patch: LanguageSettings) {
    this.update({
      byLanguage: { ...this.values.byLanguage, [code]: { ...this.of(code), ...patch } },
    });
  }

  newPerDayIn(code: string) {
    return this.of(code).newPerDay ?? this.values.newPerDay;
  }

  setTheme(mode: ThemeMode) {
    this.theme = mode;
    try {
      localStorage.setItem(THEME_KEY, mode);
    } catch {
      // As above.
    }
  }
}

export const settings = new SettingsStore();
