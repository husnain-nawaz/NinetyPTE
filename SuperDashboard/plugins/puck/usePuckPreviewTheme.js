import { useLayoutEffect } from 'react';
import { usePortal } from '../../../PTEDashboard/shared/portalContext';
import { useTheme } from '../../../frontend/src/theme/themeContext';
import { applyAppearanceToDocument, applyThemeToDocument } from '../../../frontend/src/theme/themeEngine';

export default function usePuckPreviewTheme(previewDocument) {
  const { portalDarkMode } = usePortal();
  const { effectiveTheme } = useTheme();

  useLayoutEffect(() => {
    if (!previewDocument) return;
    applyThemeToDocument(effectiveTheme, previewDocument);
    applyAppearanceToDocument(portalDarkMode, previewDocument);
  }, [effectiveTheme, portalDarkMode, previewDocument]);
}
