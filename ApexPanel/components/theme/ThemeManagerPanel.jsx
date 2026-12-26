import { ApexPanelPageHeading } from '../ApexPanelPagePin';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { CyanBarsLoader } from '../../../PTEDashboard/shared/CyanBarsLoader';
import {
  CalendarDays,
  CheckCircle2,
  Eye,
  EyeOff,
  Layers,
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
import { EVENT_THEME_PREVIEW_PARAM } from '../../../frontend/src/theme/useEventRoutePreview';
import useSuccessNotice from '../useSuccessNotice';
import EventThemeGallery from './EventThemeGallery';
import ThemeSchedulesPanel from './ThemeSchedulesPanel';
import RecycleBinToggle from '../recycle-bin/RecycleBinToggle';
import RecycleBinConfirmation from '../recycle-bin/RecycleBinConfirmation';
import { customThemesRecycleBin } from '../recycle-bin/uiRecycleBinApi';
import useRecycleBin from '../recycle-bin/useRecycleBin';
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

const THEME_SECTIONS = [
  { id: 'built-in', label: 'Built-in', Icon: Layers },
  { id: 'events', label: 'Events', Icon: CalendarDays },
  { id: 'custom', label: 'Custom', Icon: Wand2 },
  { id: 'behavior', label: 'Site-wide Behavior', Icon: Moon },
];

const headerActionClass = 'grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:border-theme-primary hover:text-theme-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-primary disabled:cursor-not-allowed disabled:opacity-45 dark:border-zinc-700 dark:bg-[#1a1f28] dark:text-zinc-200 dark:hover:text-theme-dark-accent';

function createSlugId(name) {
  const base = String(name || 'custom-theme')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32) || 'custom-theme';
  return `custom-${base}-${Date.now().toString(36).slice(-4)}`;
}

/**
 * ApexPanel Theme Studio: switch between 3 pre-built templates, create/edit custom themes,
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
    refreshWebsiteTheme,
  } = useTheme();

  const sectionId = useId();
  const [activeSection, setActiveSection] = useState('built-in');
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
  const [showDeleted, setShowDeleted] = useState(false);
  const [statusMessage, setStatusMessage] = useSuccessNotice();
  const [errorMessage, setErrorMessage] = useState('');
  const bin = useRecycleBin(showDeleted && activeSection === 'custom', customThemesRecycleBin, async (theme, action) => {
    setStatusMessage(action === 'restore' ? `Restored “${theme.name}”.` : `Permanently deleted “${theme.name}”.`);
    if (action === 'restore') await refreshWebsiteTheme({ force: true });
  });
  const displayedCustomThemes = showDeleted ? bin.items : siteThemeConfig.customThemes;
  const customThemesLoading = (showDeleted ? bin.loading : themeLoading) && !displayedCustomThemes.length;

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

  const selectSection = (id) => {
    if (activeSection === 'events' && id !== activeSection && previewTheme?.isEventPreset) {
      setPreviewTheme(null);
    }
    setActiveSection(id);
  };

  const navigateSections = (event, index) => {
    const count = THEME_SECTIONS.length;
    const nextIndex = {
      ArrowLeft: (index + count - 1) % count,
      ArrowRight: (index + 1) % count,
      Home: 0,
      End: count - 1,
    }[event.key];
    if (typeof nextIndex !== 'number') return;
    event.preventDefault();
    event.currentTarget.parentElement.children[nextIndex].focus();
    selectSection(THEME_SECTIONS[nextIndex].id);
  };

  const sectionPanel = (id) => ({
    id: `${sectionId}-${id}-panel`,
    role: 'tabpanel',
    'aria-labelledby': `${sectionId}-${id}-tab`,
    hidden: activeSection !== id,
    tabIndex: 0,
  });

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
    message: `This moves the custom theme and any schedules using it to the Recycle Bin. If it is active, the website will switch to ${DEFAULT_THEME.name}.`,
    itemLabel: theme.name,
    confirmLabel: 'Move to Recycle Bin',
    destructive: true,
    run: async (config) => {
      const deletingActive = config.activeThemeId === theme.id;
      await saveWebsiteTheme({
        ...config,
        customThemes: config.customThemes.filter((item) => item.id !== theme.id),
        eventSchedules: config.eventSchedules.filter((schedule) => schedule.themeId !== theme.id),
        ...(deletingActive
          ? { activeThemeId: DEFAULT_THEME.id, activeTokens: { ...DEFAULT_THEME_TOKENS } }
          : {}),
      });
      if (editingCustomId === theme.id) setEditingCustomId(null);
      if (previewTheme?.id === theme.id) setPreviewTheme(null);
      const message = `Moved custom theme “${theme.name}” to the Recycle Bin.`;
      setStatusMessage(message);
      notify.deleted(message, { recordAdmin: true, section: 'Theme' });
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
  const previewLoading = !errorMessage && previewTheme && eventDesignStatus === 'loading';
  const feedback = previewLoading ? <CyanBarsLoader compact label={`Loading ${previewTheme.name} preview`} /> : (statusMessage || errorMessage || previewTheme) && (
    <p
      role="status"
      className={`flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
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
          : previewTheme ? `Previewing "${previewTheme.name}" on this page.` : statusMessage)}
      </span>
      {!errorMessage && previewTheme?.isEventPreset && eventDesignStatus === 'ready' && (
        <span className="flex flex-wrap gap-x-3 gap-y-1">
          <a className="underline underline-offset-2" href={`/?${EVENT_THEME_PREVIEW_PARAM}=${previewTheme.id}`} target="_blank" rel="noopener">Preview homepage</a>
          <a className="underline underline-offset-2" href={`/v1/core/dashboard?${EVENT_THEME_PREVIEW_PARAM}=${previewTheme.id}`} target="_blank" rel="noopener">Preview student dashboard</a>
        </span>
      )}
    </p>
  );

  return (
    <section aria-labelledby="theme-heading" className="space-y-6">
      <div className="flex items-start justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Palette className="size-5 shrink-0 text-theme-primary dark:text-theme-dark-accent" aria-hidden="true" />
            <ApexPanelPageHeading id="theme-heading" className={`text-xl font-black ${darkMode ? 'text-white' : 'text-slate-900'}`}>
              Website Theme &amp; Dark Mode Studio
            </ApexPanelPageHeading>
          </div>
          <p className={`mt-1 text-xs ${darkMode ? 'text-zinc-400' : 'text-slate-500'}`}>
            Manage website themes, event presets, and light or dark mode.
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            disabled={Boolean(appearanceLocked)}
            onClick={() => setPortalDarkMode((prev) => !prev)}
            aria-label={darkMode ? 'Preview Light' : 'Preview Dark'}
            title={appearanceLocked ? 'Appearance is locked in Site-wide Behavior' : darkMode ? 'Preview Light' : 'Preview Dark'}
            className={headerActionClass}
          >
            {darkMode ? <Sun aria-hidden="true" className="size-4" /> : <Moon aria-hidden="true" className="size-4" />}
          </button>

          <button
            type="button"
            disabled={themeBusy || (activeTheme.id === DEFAULT_THEME.id && siteThemeConfig.appearanceMode === 'user-light')}
            onClick={handleResetTheme}
            aria-label="Reset Default"
            aria-haspopup="dialog"
            title="Reset Default"
            className={headerActionClass}
          >
            <RotateCcw aria-hidden="true" className="size-4" />
          </button>
        </div>
      </div>

      <div role="tablist" aria-label="Theme settings" className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-100/80 p-1 sm:grid-cols-4 dark:border-zinc-800 dark:bg-zinc-900">
        {THEME_SECTIONS.map(({ id, label, Icon }, index) => (
          <button
            key={id}
            id={`${sectionId}-${id}-tab`}
            type="button"
            role="tab"
            aria-selected={activeSection === id}
            aria-controls={`${sectionId}-${id}-panel`}
            tabIndex={activeSection === id ? 0 : -1}
            onClick={() => selectSection(id)}
            onKeyDown={(event) => navigateSections(event, index)}
            className="flex min-h-10 min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-transparent px-2 py-1.5 text-center text-xs leading-tight font-bold text-slate-600 hover:bg-white/70 focus-visible:outline-2 focus-visible:outline-theme-primary aria-selected:border-slate-200 aria-selected:bg-white aria-selected:text-theme-primary aria-selected:shadow-xs dark:text-zinc-300 dark:hover:bg-zinc-800 dark:aria-selected:border-zinc-700 dark:aria-selected:bg-zinc-800 dark:aria-selected:text-theme-dark-accent"
          >
            <Icon className="size-4 shrink-0" aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {!builderOpen && feedback}

      {/* Website Dark Mode Behavior Control */}
      <div {...sectionPanel('behavior')} className={cardClass}>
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

      <div {...sectionPanel('events')} className="space-y-6">
        {activeSection === 'events' && (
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
        )}
        <ThemeSchedulesPanel
          editor={scheduleEditor}
          onEditorChange={setScheduleEditor}
          onRequestChange={requestChange}
          onStatus={setStatusMessage}
        />
      </div>

      {/* Default + 3 Pre-Built Template Themes */}
      <div {...sectionPanel('built-in')} className={cardClass}>
        <div className="mb-4">
          <h2 className={`text-sm font-black ${darkMode ? 'text-white' : 'text-slate-900'}`}>
            Built-in Themes
          </h2>
          <p className={`text-xs ${darkMode ? 'text-zinc-400' : 'text-slate-500'}`}>
            Applying a theme updates both light and dark palettes across the website after confirmation.
          </p>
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

      <div {...sectionPanel('custom')} className={cardClass}>
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <h2 className={`text-sm font-black ${darkMode ? 'text-white' : 'text-slate-900'}`}>
            Custom Themes{!customThemesLoading && ` (${displayedCustomThemes.length})`}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <RecycleBinToggle active={showDeleted} disabled={themeBusy} onClick={() => {
              setShowDeleted(!showDeleted);
              if (!showDeleted) bin.reload();
            }} />
            {!showDeleted && <button
              type="button"
              aria-haspopup="dialog"
              disabled={themeBusy}
              onClick={handleStartNewCustom}
              className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-theme-primary px-3 py-1.5 text-xs font-bold text-theme-on-primary hover:bg-theme-primary-hover hover:text-theme-on-primary-hover disabled:opacity-50"
            >
              <Plus aria-hidden="true" className="size-3.5" />
              <span>Create Your Own Theme</span>
            </button>}
          </div>
        </div>
        {displayedCustomThemes.length ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {displayedCustomThemes.map((customTheme) => (
              <ThemeTemplateCard
                key={customTheme.id}
                theme={customTheme}
                badgeLabel="Custom"
                isActive={!showDeleted && activeTheme.id === customTheme.id}
                darkMode={darkMode}
                busy={themeBusy}
                onApply={handleApplyTheme}
                onCustomize={handleLoadIntoBuilder}
                onDelete={handleDeleteCustomTheme}
                onRestore={showDeleted ? bin.requestRestore : undefined}
                onPurge={showDeleted ? bin.requestPurge : undefined}
              />
            ))}
          </div>
        ) : customThemesLoading ? <CyanBarsLoader label="Loading custom themes" /> : (
          <p className="rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center text-sm text-slate-600 dark:border-zinc-700 dark:text-zinc-400">
            {showDeleted ? (bin.error || 'No deleted custom themes.') : 'No custom themes saved yet.'}
            {showDeleted && bin.error && <button type="button" className="ml-2 font-semibold underline" onClick={bin.reload}>Retry</button>}
          </p>
        )}
      </div>

      <RecycleBinConfirmation bin={bin} restoreMessage="This theme will return to the library. Apply it when it is ready."
        purgeMessage="This permanently deletes the theme. Any deleted schedules using it will lose the theme required for restore." />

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
