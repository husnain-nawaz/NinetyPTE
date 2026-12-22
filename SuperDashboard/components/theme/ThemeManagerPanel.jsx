import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Moon,
  Palette,
  Plus,
  RotateCcw,
  Save,
  Sun,
  Wand2,
  X,
} from 'lucide-react';
import { usePortal } from '../../../PTEDashboard/shared/portalContext';
import {
  DEFAULT_THEME,
  DEFAULT_THEME_TOKENS,
  mixHex,
  normalizeHexColor,
  PREBUILT_THEME_TEMPLATES,
  useTheme,
} from '../../../frontend/src/theme';
import ConfirmDeleteModal from '../../../frontend/src/components/common/ConfirmDeleteModal';
import { notify } from '../../../frontend/src/notifications';
import { loadEventThemeDesign } from '../../../frontend/src/theme/eventThemeLoader';
import EventThemeSurface from '../../../frontend/src/theme/EventThemeSurface';
import { EVENT_THEME_PREVIEW_PARAM } from '../../../frontend/src/theme/EventThemeRoutePreview';
import useSuccessNotice from '../useSuccessNotice';
import EventThemeGallery from './EventThemeGallery';
import ThemeSchedulesPanel from './ThemeSchedulesPanel';
import ThemeTemplateCard from './ThemeTemplateCard';

const LIGHT_TOKEN_FIELDS = [
  { key: 'primary', label: 'Primary Brand Color', hint: 'Main buttons, tabs, active pills' },
  { key: 'primaryHover', label: 'Primary Hover Color', hint: 'Hover state for primary buttons' },
  { key: 'secondary', label: 'Secondary Deep Ink', hint: 'Headings, top bars, dark ink links' },
  { key: 'navbarFrom', label: 'Navbar / Hero Start', hint: 'Left gradient start stop' },
  { key: 'navbarVia', label: 'Navbar / Hero Mid', hint: 'Middle gradient blend stop' },
  { key: 'navbarTo', label: 'Navbar / Hero End', hint: 'Right gradient accent stop' },
  { key: 'lightBg', label: 'Light Page Canvas', hint: 'Page background in Light Mode' },
  { key: 'lightSurface', label: 'Light Card Surface', hint: 'Cards and panels in Light Mode' },
];

const DARK_TOKEN_FIELDS = [
  { key: 'darkCanvas', label: 'Dark Canvas Background', hint: 'Root page background across site' },
  { key: 'darkSurface', label: 'Dark Card & Header', hint: 'Panels, navbars, sidebars in Dark Mode' },
  { key: 'darkElevated', label: 'Dark Input & Elevated', hint: 'Inputs, dropdowns, raised containers' },
  { key: 'darkBorder', label: 'Dark Border Color', hint: 'Dividers and card outlines in Dark Mode' },
  { key: 'darkAccent', label: 'Dark Highlight Accent', hint: 'Active links, icons, glow in Dark Mode' },
  { key: 'darkText', label: 'Dark Primary Text', hint: 'Main readable text on dark cards' },
];

const APPEARANCE_OPTIONS = [
  {
    id: 'user-light',
    title: 'Default Light',
    subtitle: 'Site starts Light; visitors can toggle Dark Mode',
    Icon: Sun,
  },
  {
    id: 'user-dark',
    title: 'Default Dark',
    subtitle: 'Whole site defaults to Dark Mode; visitors can toggle',
    Icon: Moon,
  },
  {
    id: 'force-dark',
    title: 'Always Dark (Locked)',
    subtitle: 'Enforces Dark Mode across the entire website',
    Icon: Lock,
  },
  {
    id: 'force-light',
    title: 'Always Light (Locked)',
    subtitle: 'Enforces Light Mode across the entire website',
    Icon: Lock,
  },
];

function createSlugId(name) {
  const base = String(name || 'custom-theme')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32) || 'custom-theme';
  return `custom-${base}-${Date.now().toString(36).slice(-4)}`;
}

/**
 * Super Admin Theme Studio: switch between 3 pre-built templates, create/edit custom themes,
 * configure site-wide Dark Mode behavior & palette, and persist everything in MySQL.
 */
export default function ThemeManagerPanel({ darkMode }) {
  const { setPortalDarkMode, appearanceLocked } = usePortal();
  const {
    siteThemeConfig,
    activeTheme,
    previewTheme,
    eventDesignStatus,
    themeLoading,
    themeSaving,
    setPreviewTheme,
    saveWebsiteTheme,
  } = useTheme();

  const [builderOpen, setBuilderOpen] = useState(false);
  const builderRef = useRef(null);
  const builderHeadingRef = useRef(null);
  const [editingCustomId, setEditingCustomId] = useState(null);
  const [draftName, setDraftName] = useState('My Custom Theme');
  const [draftDescription, setDraftDescription] = useState('Custom brand light & dark theme');
  const [draftTokens, setDraftTokens] = useState(() => ({ ...activeTheme.tokens }));
  const [pendingChange, setPendingChange] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [scheduleEditor, setScheduleEditor] = useState(null);
  const [statusMessage, setStatusMessage] = useSuccessNotice();
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => () => setPreviewTheme(null), [setPreviewTheme]);

  useLayoutEffect(() => {
    if (!builderOpen) return;
    const builder = builderRef.current;
    builder.showModal();
    builderHeadingRef.current?.focus({ preventScroll: true });
    return () => builder.close();
  }, [builderOpen]);

  const themeBusy = themeLoading || themeSaving || confirming;
  const cardClass = darkMode
    ? 'rounded-2xl border border-zinc-800 bg-[#14171c] p-5'
    : 'rounded-2xl border border-slate-200 bg-white p-5';

  const clearAlerts = () => {
    setStatusMessage('');
    setErrorMessage('');
  };

  const requestChange = (change) => {
    clearAlerts();
    setPendingChange(change);
  };

  const confirmChange = async () => {
    if (!pendingChange || themeBusy) return;
    setConfirming(true);
    clearAlerts();
    try {
      await pendingChange.run(siteThemeConfig);
      setPendingChange(null);
    } catch (error) {
      setErrorMessage(error.message || 'Failed to save website theme settings.');
    } finally {
      setConfirming(false);
    }
  };

  const handleApplyTheme = (theme) => requestChange({
    title: 'Apply Website Theme?',
    message: 'This will apply the theme across the website for all visitors.',
    itemLabel: theme.name,
    confirmLabel: 'Apply Theme',
    run: async (config) => {
      const tokens = theme.isEventPreset ? (await loadEventThemeDesign(theme.id)).tokens : theme.tokens;
      const activeTokens = { ...DEFAULT_THEME_TOKENS, ...tokens };
      await saveWebsiteTheme({ ...config, activeThemeId: theme.id, activeTokens });
      setDraftTokens(activeTokens);
      setStatusMessage(`Applied "${theme.name}" across the website.`);
      notify.updated(`Applied "${theme.name}" theme website-wide.`, { recordAdmin: true, section: 'Theme' });
    },
  });

  const handleAppearanceModeChange = (modeId, title) => requestChange({
    title: 'Change Website Appearance?',
    message: 'This will update the light and dark mode settings for all visitors.',
    itemLabel: title,
    confirmLabel: 'Change Appearance',
    run: async (config) => {
      await saveWebsiteTheme({
        ...config,
        appearanceMode: modeId,
        modeRevision: config.modeRevision + 1,
      });
      setStatusMessage(`Website appearance updated to "${title}".`);
      notify.updated(`Site-wide dark mode set to "${title}".`, { recordAdmin: true, section: 'Theme' });
    },
  });

  const handleResetTheme = () => requestChange({
    title: 'Reset to the Default Theme?',
    message: `This will restore ${DEFAULT_THEME.name} and Default Light across the website.`,
    confirmLabel: 'Reset Default',
    run: async (config) => {
      await saveWebsiteTheme({
        ...config,
        activeThemeId: DEFAULT_THEME.id,
        activeTokens: { ...DEFAULT_THEME_TOKENS },
        appearanceMode: 'user-light',
        modeRevision: config.modeRevision + 1,
      });
      setDraftTokens({ ...DEFAULT_THEME_TOKENS });
      setStatusMessage(`Restored ${DEFAULT_THEME.name} and Default Light.`);
      notify.updated(`Restored the ${DEFAULT_THEME.name} default theme.`, { recordAdmin: true, section: 'Theme' });
    },
  });

  const handleLoadIntoBuilder = (theme) => {
    clearAlerts();
    setPreviewTheme(null);
    const isCustom = Boolean(theme.isCustom);
    setEditingCustomId(isCustom ? theme.id : null);
    setDraftName(isCustom ? theme.name : `${theme.name} Custom`);
    setDraftDescription(theme.description || 'Custom website palette');
    setDraftTokens({ ...DEFAULT_THEME_TOKENS, ...theme.tokens });
    setBuilderOpen(true);
  };

  const handleStartNewCustom = () => {
    clearAlerts();
    setPreviewTheme(null);
    setEditingCustomId(null);
    setDraftName(`Custom Theme ${(siteThemeConfig.customThemes?.length || 0) + 1}`);
    setDraftDescription('Custom light & dark theme');
    setDraftTokens({ ...activeTheme.tokens });
    setBuilderOpen(true);
  };

  const closeBuilder = () => {
    builderRef.current?.close();
    setPreviewTheme(null);
    setBuilderOpen(false);
  };

  const updateDraftToken = (key, rawValue) => {
    const next = { ...draftTokens, [key]: rawValue };
    if (key === 'primary' && /^#[0-9a-f]{6}$/i.test(rawValue)) {
      if (draftTokens.primaryHover === mixHex(draftTokens.primary, '#000000', 0.85) || draftTokens.primaryHover === DEFAULT_THEME_TOKENS.primaryHover) {
        next.primaryHover = mixHex(rawValue, '#000000', 0.85);
      }
      next.accentSoft = mixHex(rawValue, '#ffffff', 0.1);
    }
    setDraftTokens(next);
    if (previewTheme) setPreviewTheme({ ...previewTheme, tokens: sanitizeDraftTokens(next) });
  };

  const sanitizeDraftTokens = (tokensObj = draftTokens) => {
    const clean = {};
    for (const [k, def] of Object.entries(DEFAULT_THEME_TOKENS)) {
      clean[k] = normalizeHexColor(tokensObj[k], def);
    }
    return clean;
  };

  const handleToggleLivePreview = () => {
    clearAlerts();
    if (previewTheme) {
      setPreviewTheme(null);
      return;
    }
    setPreviewTheme({
      id: editingCustomId || 'preview-custom',
      name: draftName || 'Live Preview',
      tokens: sanitizeDraftTokens(),
    });
  };

  const handleSaveCustomTheme = (applyImmediately) => {
    const cleanName = draftName.trim() || 'Custom Theme';
    const cleanTokens = sanitizeDraftTokens();
    const targetId = editingCustomId || createSlugId(cleanName);
    requestChange({
      title: applyImmediately ? 'Save and Apply Custom Theme?' : 'Save Custom Theme?',
      message: applyImmediately
        ? 'This will save the custom theme and apply it across the website for all visitors.'
        : 'This will save the custom theme to the library. Choose Apply Theme on its card to use it across the website.',
      itemLabel: cleanName,
      confirmLabel: applyImmediately ? 'Save and Apply' : 'Save to Library',
      run: async (config) => {
        const existingList = config.customThemes;
        const updating = existingList.some((item) => item.id === targetId);
        const nextEntry = {
          id: targetId,
          name: cleanName,
          description: draftDescription.trim() || 'Custom Light & Dark website theme',
          isCustom: true,
          tokens: cleanTokens,
          updatedAt: new Date().toISOString(),
        };
        const customThemes = updating
          ? existingList.map((item) => (item.id === targetId ? nextEntry : item))
          : [nextEntry, ...existingList];

        await saveWebsiteTheme({
          ...config,
          customThemes,
          ...(applyImmediately ? { activeThemeId: targetId, activeTokens: cleanTokens } : {}),
        });
        setEditingCustomId(targetId);
        setDraftTokens(cleanTokens);
        setStatusMessage(applyImmediately
          ? `Saved "${cleanName}" and applied it across the website.`
          : `Saved "${cleanName}" to the custom themes library.`);
        const activity = { recordAdmin: true, section: 'Theme' };
        if (updating) notify.updated(`Updated custom theme "${cleanName}".`, activity);
        else notify.created(`Created custom theme "${cleanName}".`, activity);
      },
    });
  };

  const handleDeleteCustomTheme = (theme) => requestChange({
    title: 'Delete Custom Theme?',
    message: `This will permanently delete the custom theme. If it is active, the website will switch to ${DEFAULT_THEME.name}.`,
    itemLabel: theme.name,
    confirmLabel: 'Delete Theme',
    destructive: true,
    run: async (config) => {
      const deletingActive = config.activeThemeId === theme.id;
      await saveWebsiteTheme({
        ...config,
        customThemes: config.customThemes.filter((item) => item.id !== theme.id),
        ...(deletingActive
          ? { activeThemeId: DEFAULT_THEME.id, activeTokens: { ...DEFAULT_THEME_TOKENS } }
          : {}),
      });
      if (editingCustomId === theme.id) setEditingCustomId(null);
      setStatusMessage(`Deleted custom theme "${theme.name}".`);
      notify.deleted(`Deleted custom theme "${theme.name}".`, { recordAdmin: true, section: 'Theme' });
    },
  });

  const renderColorInput = ({ key, label, hint }) => {
    const validColor = normalizeHexColor(draftTokens[key], DEFAULT_THEME_TOKENS[key]);
    return (
      <div
        key={key}
        className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 ${
          darkMode ? 'border-zinc-800 bg-[#181c23]' : 'border-slate-200 bg-slate-50/60'
        }`}
      >
        <div className="min-w-0">
          <p className={`text-xs font-bold truncate ${darkMode ? 'text-zinc-100' : 'text-slate-800'}`}>{label}</p>
          <p className={`text-[10px] truncate ${darkMode ? 'text-zinc-400' : 'text-slate-500'}`}>{hint}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <input
            type="text"
            value={draftTokens[key] || ''}
            onChange={(e) => updateDraftToken(key, e.target.value)}
            aria-label={`${label} hex code`}
            className={`w-[78px] rounded-lg border px-2 py-1 text-[11px] font-mono uppercase ${
              darkMode
                ? 'border-zinc-700 bg-[#14171c] text-zinc-200'
                : 'border-slate-200 bg-white text-slate-700'
            }`}
          />
          <input
            type="color"
            value={validColor}
            onChange={(e) => updateDraftToken(key, e.target.value)}
            aria-label={`${label} color picker`}
            className="h-8 w-8 cursor-pointer rounded-lg border border-slate-300/60 bg-transparent p-0"
          />
        </div>
      </div>
    );
  };

  const previewTokens = sanitizeDraftTokens();
  const feedback = (statusMessage || errorMessage || previewTheme) && (
    <p
      role="status"
      className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
        errorMessage
          ? 'border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400'
          : previewTheme
            ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400'
            : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
      }`}
    >
      {!errorMessage && !previewTheme && <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />}
      <span className="min-w-0 break-words">
        {errorMessage || (previewTheme && eventDesignStatus === 'error'
          ? `Could not load "${previewTheme.name}". Stop the preview and try again.`
          : previewTheme && eventDesignStatus === 'loading'
            ? `Loading "${previewTheme.name}" preview…`
            : previewTheme ? `Previewing "${previewTheme.name}" on this page.` : statusMessage)}
      </span>
    </p>
  );

  return (
    <section aria-labelledby="theme-heading" className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Palette className="w-5 h-5 text-cyan-500" />
            <h1 id="theme-heading" className={`text-xl font-black ${darkMode ? 'text-white' : 'text-slate-900'}`}>
              Website Theme &amp; Dark Mode Studio
            </h1>
          </div>
          <p className={`text-xs mt-1 ${darkMode ? 'text-zinc-400' : 'text-slate-500'}`}>
            Customize light &amp; dark colors across the entire website — Landing Page, Student Portal, Practice Arena, Mock Tests, and Super Admin. Stored permanently in MySQL.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={Boolean(appearanceLocked)}
            onClick={() => setPortalDarkMode((prev) => !prev)}
            title={appearanceLocked ? 'Mode is currently locked below' : 'Toggle Dark Mode preview'}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition cursor-pointer disabled:opacity-50 ${
              darkMode
                ? 'border-zinc-700 bg-[#1a1f28] text-cyan-300 hover:border-cyan-400'
                : 'border-slate-200 bg-white text-slate-700 hover:border-cyan-400 hover:text-cyan-700'
            }`}
          >
            {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            <span>{darkMode ? 'Preview Light' : 'Preview Dark'}</span>
          </button>

          <button
            type="button"
            disabled={themeBusy || (activeTheme.id === DEFAULT_THEME.id && siteThemeConfig.appearanceMode === 'user-light')}
            onClick={handleResetTheme}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition cursor-pointer disabled:opacity-45 ${
              darkMode
                ? 'border-zinc-700 text-zinc-300 hover:border-cyan-400'
                : 'border-slate-200 bg-white text-slate-700 hover:border-cyan-400'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Default</span>
          </button>
        </div>
      </div>

      {!builderOpen && feedback}

      {previewTheme?.isEventPreset && eventDesignStatus === 'ready' && (
        <EventThemeSurface surface="Workspace" title="Event layout preview" preview>
          <a className="event-action event-action--primary" href={`/?${EVENT_THEME_PREVIEW_PARAM}=${previewTheme.id}`} target="_blank" rel="noopener">Preview public homepage</a>
          <a className="event-action event-action--outline" href={`/v1/core/dashboard?${EVENT_THEME_PREVIEW_PARAM}=${previewTheme.id}`} target="_blank" rel="noopener">Preview student dashboard</a>
        </EventThemeSurface>
      )}

      {/* Website Dark Mode Behavior Control */}
      <div className={cardClass}>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <div>
            <h2 className={`text-sm font-black ${darkMode ? 'text-white' : 'text-slate-900'}`}>
              Site-Wide Dark Mode Behavior
            </h2>
            <p className={`text-xs ${darkMode ? 'text-zinc-400' : 'text-slate-500'}`}>
              Choose whether Dark Mode applies automatically across the entire website or remains visitor-selectable. Saved in MySQL.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 self-start px-2.5 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-[11px] font-bold text-cyan-500">
            Active Theme: {activeTheme.name}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {APPEARANCE_OPTIONS.map(({ id, title, subtitle, Icon }) => {
            const selected = siteThemeConfig.appearanceMode === id;
            return (
              <button
                key={id}
                type="button"
                disabled={themeBusy || selected}
                aria-pressed={selected}
                onClick={() => handleAppearanceModeChange(id, title)}
                className={`rounded-xl border p-3.5 text-left transition cursor-pointer ${
                  selected
                    ? 'border-cyan-500 bg-cyan-500/10 ring-2 ring-cyan-500/15'
                    : darkMode
                      ? 'border-zinc-800 bg-[#181c23] hover:border-zinc-700'
                      : 'border-slate-200 bg-slate-50/70 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-xs font-extrabold ${selected ? 'text-cyan-500' : darkMode ? 'text-white' : 'text-slate-800'}`}>
                    {title}
                  </span>
                  <Icon className={`w-4 h-4 shrink-0 ${selected ? 'text-cyan-500' : darkMode ? 'text-zinc-400' : 'text-slate-400'}`} />
                </div>
                <p className={`text-[11px] mt-1 leading-snug ${darkMode ? 'text-zinc-400' : 'text-slate-500'}`}>
                  {subtitle}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      <EventThemeGallery
        activeId={activeTheme.id}
        previewId={previewTheme?.id}
        busy={themeBusy}
        onPreview={(preset) => {
          clearAlerts();
          setPreviewTheme(previewTheme?.id === preset.id ? null : preset);
        }}
        onApply={handleApplyTheme}
        onSchedule={(preset) => setScheduleEditor({ preset })}
      />

      {/* Default + 3 Pre-Built Template Themes */}
      <div className={cardClass}>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <div>
            <h2 className={`text-sm font-black ${darkMode ? 'text-white' : 'text-slate-900'}`}>
              Built-in Themes
            </h2>
            <p className={`text-xs ${darkMode ? 'text-zinc-400' : 'text-slate-500'}`}>
              Applying a theme updates both light and dark palettes across the website after confirmation.
            </p>
          </div>
          <button
            type="button"
            aria-haspopup="dialog"
            disabled={themeBusy}
            onClick={handleStartNewCustom}
            className="inline-flex items-center gap-1.5 self-start px-3 py-1.5 rounded-xl bg-theme-primary text-theme-on-primary hover:bg-theme-primary-hover hover:text-theme-on-primary-hover text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Your Own Theme</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          <ThemeTemplateCard
            theme={DEFAULT_THEME}
            badgeLabel="Default"
            isActive={activeTheme.id === DEFAULT_THEME.id}
            darkMode={darkMode}
            busy={themeBusy}
            onApply={handleApplyTheme}
            onCustomize={handleLoadIntoBuilder}
          />
          {PREBUILT_THEME_TEMPLATES.map((template, idx) => (
            <ThemeTemplateCard
              key={template.id}
              theme={template}
              badgeLabel={`Template ${idx + 1}`}
              isActive={activeTheme.id === template.id}
              darkMode={darkMode}
              busy={themeBusy}
              onApply={handleApplyTheme}
              onCustomize={handleLoadIntoBuilder}
            />
          ))}
        </div>
      </div>

      {/* Saved Custom Themes Library */}
      {(siteThemeConfig.customThemes || []).length > 0 && (
        <div className={cardClass}>
          <h2 className={`text-sm font-black mb-1 ${darkMode ? 'text-white' : 'text-slate-900'}`}>
            Your Saved Custom Themes ({siteThemeConfig.customThemes.length})
          </h2>
          <p className={`text-xs mb-4 ${darkMode ? 'text-zinc-400' : 'text-slate-500'}`}>
            Custom themes stored in your database — apply, edit, or delete anytime.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {siteThemeConfig.customThemes.map((customTheme) => (
              <ThemeTemplateCard
                key={customTheme.id}
                theme={customTheme}
                badgeLabel="Custom"
                isActive={activeTheme.id === customTheme.id}
                darkMode={darkMode}
                busy={themeBusy}
                onApply={handleApplyTheme}
                onCustomize={handleLoadIntoBuilder}
                onDelete={handleDeleteCustomTheme}
              />
            ))}
          </div>
        </div>
      )}

      <ThemeSchedulesPanel editor={scheduleEditor} onEditorChange={setScheduleEditor} onRequestChange={requestChange} onStatus={setStatusMessage} />

      {builderOpen && (
        <dialog
          ref={builderRef}
          aria-labelledby="custom-theme-builder-heading"
          className="fixed inset-0 m-auto max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl open:flex backdrop:bg-slate-950/60 sm:max-h-[calc(100dvh-2rem)] sm:w-[calc(100%-2rem)] dark:border-zinc-700 dark:bg-[#14171c] dark:text-zinc-100"
          onCancel={(event) => {
            event.preventDefault();
            closeBuilder();
          }}
        >
          <header className="relative flex shrink-0 flex-col gap-2.5 border-b border-slate-200 px-4 py-3 pr-14 sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:pr-16 dark:border-zinc-700">
            <div className="flex items-center gap-2">
              <Wand2 className="h-4 w-4 shrink-0 text-theme-primary dark:text-theme-dark-accent" aria-hidden="true" />
              <h2 id="custom-theme-builder-heading" ref={builderHeadingRef} tabIndex={-1} className="text-base font-black outline-none">
                {editingCustomId ? 'Edit Custom Theme' : 'Create Your Own Theme'}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {editingCustomId && (
                <button
                  type="button"
                  onClick={handleStartNewCustom}
                  className={`px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                    darkMode ? 'border-zinc-700 text-zinc-300' : 'border-slate-200 text-slate-600'
                  }`}
                >
                  New Blank Theme
                </button>
              )}
              <button
                type="button"
                aria-pressed={Boolean(previewTheme)}
                onClick={handleToggleLivePreview}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
                  previewTheme
                    ? 'border-amber-500 bg-amber-500/15 text-amber-500'
                    : darkMode
                      ? 'border-zinc-700 bg-[#181c23] text-zinc-200 hover:border-cyan-400'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-cyan-400'
                }`}
              >
                {previewTheme ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{previewTheme ? 'Stop Live Preview' : 'Preview on This Page'}</span>
              </button>
            </div>
            <button
              type="button"
              aria-label="Close theme builder"
              onClick={closeBuilder}
              className="absolute right-3 top-2.5 inline-grid size-8 cursor-pointer place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 sm:right-4 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </header>

          <div className="min-h-0 overflow-y-auto overscroll-contain px-4 py-5 sm:px-5">
            {/* Name & Description */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
              <label className="space-y-1">
                <span className={`block text-[11px] font-bold ${darkMode ? 'text-zinc-300' : 'text-slate-700'}`}>
                  Theme Name
                </span>
                <input
                  type="text"
                  value={draftName}
                  maxLength={60}
                  onChange={(e) => setDraftName(e.target.value)}
                  placeholder="e.g. Midnight Indigo Pro"
                  className={`w-full rounded-xl border px-3 py-2 text-xs font-semibold ${
                    darkMode
                      ? 'border-zinc-700 bg-[#181c23] text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-900'
                  }`}
                />
              </label>
              <label className="space-y-1">
                <span className={`block text-[11px] font-bold ${darkMode ? 'text-zinc-300' : 'text-slate-700'}`}>
                  Description (Optional)
                </span>
                <input
                  type="text"
                  value={draftDescription}
                  maxLength={140}
                  onChange={(e) => setDraftDescription(e.target.value)}
                  placeholder="Brand colors for institute / student portal"
                  className={`w-full rounded-xl border px-3 py-2 text-xs ${
                    darkMode
                      ? 'border-zinc-700 bg-[#181c23] text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-900'
                  }`}
                />
              </label>
            </div>

            {/* Color Pickers Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-5">
              <div className="space-y-2.5">
                <h3 className={`text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5 ${
                  darkMode ? 'text-cyan-400' : 'text-cyan-700'
                }`}>
                  <Sun className="w-3.5 h-3.5" />
                  <span>Light Mode &amp; Brand Colors</span>
                </h3>
                <div className="space-y-2">
                  {LIGHT_TOKEN_FIELDS.map(renderColorInput)}
                </div>
              </div>

              <div className="space-y-2.5">
                <h3 className={`text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5 ${
                  darkMode ? 'text-cyan-400' : 'text-cyan-700'
                }`}>
                  <Moon className="w-3.5 h-3.5" />
                  <span>Dark Mode Colors (Site-Wide)</span>
                </h3>
                <div className="space-y-2">
                  {DARK_TOKEN_FIELDS.map(renderColorInput)}
                </div>
              </div>
            </div>

            {/* Live Light + Dark Mockup Comparison */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Light Mockup */}
              <div
                className="rounded-2xl border border-slate-200 p-4 space-y-3"
                style={{ backgroundColor: previewTokens.lightBg }}
              >
                <div
                  className="rounded-xl px-3.5 py-2.5 text-white flex items-center justify-between text-xs font-extrabold"
                  style={{
                    background: `linear-gradient(90deg, ${previewTokens.navbarFrom}, ${previewTokens.navbarVia}, ${previewTokens.navbarTo})`,
                  }}
                >
                  <span>ninetypte</span>
                  <span className="text-[10px] bg-white/20 px-2 py-0.5 rounded-full">Light Mode Preview</span>
                </div>
                <div
                  className="rounded-xl border border-slate-200/80 p-3.5 space-y-2.5"
                  style={{ backgroundColor: previewTokens.lightSurface }}
                >
                  <p className="text-xs font-extrabold" style={{ color: previewTokens.secondary }}>
                    PTE Academic &amp; Core Dashboard
                  </p>
                  <div className="flex items-center gap-2">
                    <span
                      className="px-3 py-1.5 rounded-lg text-[11px] font-bold text-white"
                      style={{ backgroundColor: previewTokens.primary }}
                    >
                      Primary Button
                    </span>
                    <span
                      className="px-3 py-1.5 rounded-lg text-[11px] font-bold text-white"
                      style={{ backgroundColor: previewTokens.primaryHover }}
                    >
                      Hover State
                    </span>
                  </div>
                </div>
              </div>

              {/* Dark Mockup */}
              <div
                className="rounded-2xl border p-4 space-y-3"
                style={{
                  backgroundColor: previewTokens.darkCanvas,
                  borderColor: previewTokens.darkBorder,
                }}
              >
                <div
                  className="rounded-xl px-3.5 py-2 text-xs font-extrabold flex items-center justify-between border"
                  style={{
                    backgroundColor: previewTokens.darkSurface,
                    borderColor: previewTokens.darkBorder,
                    color: previewTokens.darkText,
                  }}
                >
                  <span>
                    ninety<span style={{ color: previewTokens.primary }}>pte</span>
                  </span>
                  <span
                    className="text-[10px] px-2 py-0.5 rounded-full border"
                    style={{
                      borderColor: previewTokens.darkBorder,
                      color: previewTokens.darkAccent,
                      backgroundColor: previewTokens.darkElevated,
                    }}
                  >
                    Dark Mode Preview
                  </span>
                </div>
                <div
                  className="rounded-xl border p-3.5 space-y-2.5"
                  style={{
                    backgroundColor: previewTokens.darkSurface,
                    borderColor: previewTokens.darkBorder,
                  }}
                >
                  <p className="text-xs font-extrabold" style={{ color: previewTokens.darkText }}>
                    Dark Surface Card &amp;{' '}
                    <span style={{ color: previewTokens.darkAccent }}>Highlighted Link</span>
                  </p>
                  <div className="flex items-center gap-2">
                    <span
                      className="px-3 py-1.5 rounded-lg text-[11px] font-bold text-white"
                      style={{ backgroundColor: previewTokens.primary }}
                    >
                      Primary Action
                    </span>
                    <span
                      className="px-3 py-1.5 rounded-lg text-[11px] font-semibold border"
                      style={{
                        backgroundColor: previewTokens.darkElevated,
                        borderColor: previewTokens.darkBorder,
                        color: previewTokens.darkText,
                      }}
                    >
                      Input Field
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <footer className="shrink-0 space-y-2.5 border-t border-slate-200 px-4 py-3 sm:px-5 dark:border-zinc-700">
            {feedback}
            <div className="flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={themeBusy}
                onClick={() => handleSaveCustomTheme(false)}
                className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border text-xs font-bold transition cursor-pointer disabled:opacity-50 ${
                  darkMode
                    ? 'border-zinc-700 text-zinc-200 hover:border-cyan-400'
                    : 'border-slate-200 text-slate-700 hover:border-cyan-400'
                }`}
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save to Library Only</span>
              </button>

              <button
                type="button"
                disabled={themeBusy}
                onClick={() => handleSaveCustomTheme(true)}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-600 text-white text-xs font-extrabold shadow-xs transition cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{themeSaving ? 'Saving...' : 'Save & Apply Permanently'}</span>
              </button>
            </div>
          </footer>
        </dialog>
      )}
      <ConfirmDeleteModal
        native
        open={Boolean(pendingChange)}
        title={pendingChange?.title}
        message={(
          <>
            {pendingChange?.message}
            {errorMessage && <span className="mt-2 block text-rose-600 dark:text-rose-400" role="alert">{errorMessage}</span>}
          </>
        )}
        itemLabel={pendingChange?.itemLabel}
        confirmLabel={pendingChange?.confirmLabel}
        confirmIcon={pendingChange?.destructive ? undefined : CheckCircle2}
        primary={!pendingChange?.destructive}
        busyLabel="Saving..."
        darkMode={darkMode}
        busy={confirming || themeSaving}
        onCancel={() => setPendingChange(null)}
        onConfirm={confirmChange}
      />
    </section>
  );
}
